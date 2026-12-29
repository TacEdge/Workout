/**
 * Puts the app and its data functions on one Convex deployment, then sets the challenge up there.
 *
 *   node --import tsx scripts/release.ts development   invented family, dates already begun, sample workouts
 *   node --import tsx scripts/release.ts production    challenge.json, with the family from FAMILY_NAMES and FAMILY_CODE
 *
 * CONVEX_DEPLOY_KEY decides which deployment is touched, so its kind is checked before anything else.
 * This repository's logs may be public: nothing here prints a key, a name or the family code.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { TRY_OUT } from "../dev/example";
import { addSampleWorkouts } from "../dev/sample";
import { dayIn } from "../shared/dates";

type Target = "development" | "production";
const KIND: Record<Target, string> = { development: "dev:", production: "prod:" };

const stop = (message: string): never => {
  console.error(`\nStopped: ${message}`);
  process.exit(1);
};

const target = process.argv[2] as Target;
if (!(target in KIND)) stop('say which: "development" or "production".');

const key = process.env.CONVEX_DEPLOY_KEY ?? "";
if (!key) stop("CONVEX_DEPLOY_KEY is empty. Check the secret's name and that it belongs to this workflow's environment.");
if (!key.startsWith(KIND[target])) {
  const [kind = ""] = key.split(":");
  stop(`this is the ${target} release, but the key is ${/^(dev|prod|preview|project)$/.test(kind) ? `a "${kind}" key` : "of a kind not recognised"}. Nothing was changed.`);
}

const family = (): typeof TRY_OUT => {
  if (target === "development") return TRY_OUT;
  const participants = (process.env.FAMILY_NAMES ?? "").split(/[,\n]/).map((n) => n.trim()).filter(Boolean);
  const code = (process.env.FAMILY_CODE ?? "").trim();
  if (participants.length < 2) stop("FAMILY_NAMES is missing: the family's names, in order, with commas between. Nothing was changed.");
  if (code.replace(/[^A-Za-z0-9]/g, "").length < 12) stop("FAMILY_CODE is missing or shorter than 12 letters and numbers. Nothing was changed.");
  return { ...(JSON.parse(readFileSync("challenge.json", "utf8")) as Omit<typeof TRY_OUT, "participants" | "code">), participants, code };
};
const challenge = family();

/** Whatever a tool says, without the private parts: secrets, and the lines naming the Convex account. */
const discreet = (text: string): string =>
  [key, challenge.code, ...(target === "production" ? challenge.participants : [])]
    .reduce((t, secret) => t.replaceAll(secret, "[private]"), text)
    .split("\n")
    .filter((line) => !/▌|dashboard\.convex\.dev/.test(line))
    .join("\n");

const convex = (...args: string[]): string => {
  const result = spawnSync(process.execPath, ["node_modules/convex/bin/main.js", ...args], { encoding: "utf8" });
  if (result.status !== 0) stop(`"convex ${args[0]} ${args.find((a) => a.includes(":")) ?? ""}" did not work.\n${discreet(result.stderr || result.stdout)}`);
  return result.stdout.trim();
};

// --- The app and its functions --------------------------------------------------------------------
console.log(`Releasing to ${target}. This takes about half a minute.`);
const { FAMILY_NAMES: _names, FAMILY_CODE: _code, ...buildEnv } = process.env;
const deployed = spawnSync("npx", ["--no-install", "@convex-dev/static-hosting", "deploy"], { encoding: "utf8", env: buildEnv, maxBuffer: 64 * 1024 * 1024 });
if (deployed.status !== 0) stop(`the app was not deployed.\n${discreet(`${deployed.stdout}\n${deployed.stderr}`)}`);
console.log("The app and its functions are deployed.");

const secrets = [key, key.split("|")[1] ?? key, ...(target === "production" ? [challenge.code] : [])];
for (const file of readdirSync("dist", { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const text = readFileSync(join(file.parentPath, file.name), "latin1");
  if (secrets.some((s) => text.includes(s))) stop(`a secret is inside the app's own files (${file.name}). Replace that secret now.`);
}
console.log("No secret is inside the app's files.");

// --- The challenge --------------------------------------------------------------------------------
interface Status {
  startDate: string;
  endDate: string;
  timeZone: string;
  participants: number;
  devices: number;
  activities: number;
}
convex("run", "setup:configure", JSON.stringify(challenge));
const status = (): Status => JSON.parse(convex("run", "setup:status", JSON.stringify({ slug: challenge.slug }))) as Status;
const urls = JSON.parse(convex("run", "--component", "staticHosting", "lib:getUrls", "{}")) as { siteUrl: string; cloudUrl: string };

if (target === "development" && status().activities === 0) await addSampleWorkouts(urls.cloudUrl, challenge);

const now = status();
console.log(`\nThe ${target} site: ${urls.siteUrl}`);
console.log(`Challenge: ${now.startDate} to ${now.endDate}, ${now.timeZone}`);
console.log(`People: ${now.participants}. Phones signed in: ${now.devices}. Workouts recorded: ${now.activities}.`);
if (target === "production" && dayIn(now.timeZone, Date.now()) < now.startDate && now.activities > 0) {
  stop("the challenge has not begun, but there are workouts in it. The release is live; clear these before the first day.");
}
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `site=${urls.siteUrl}\n`);
