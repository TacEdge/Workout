/**
 * Puts the app and its data functions on one Convex deployment, then sets the challenge up there.
 *
 *   node --import tsx scripts/release.ts development          invented family, dates already begun, sample activities
 *   node --import tsx scripts/release.ts production           challenge.json, with the family from FAMILY_NAMES and FAMILY_CODE
 *   node --import tsx scripts/release.ts production --check   reads the settings and the deployment, and changes nothing
 *
 * CONVEX_DEPLOY_KEY decides which deployment is touched, so its kind is checked before anything else.
 * This repository's logs may be public: nothing here prints a key, a name or the family code.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { addSampleWorkouts } from "../dev/sample";
import { dayIn } from "../shared/dates";
import { lookAsAPhone } from "./look";
import { convexFor, inWords, readSettings, stop, type Status } from "./settings";

const settings = readSettings(process.argv[2]);
const { target, key, challenge, fingerprint } = settings;
const { discreet, attempt, convex } = convexFor(settings);

/** Null when this deployment has never had a release, or has no such challenge. */
const before = (): Status | null => {
  const functions = (JSON.parse(convex("function-spec")) as { functions: unknown[] }).functions;
  return functions.length === 0 ? null : (JSON.parse(convex("run", "setup:status", JSON.stringify({ slug: challenge.slug }))) as Status | null);
};

console.log(`Settings for ${target}: ${challenge.participants.length} people, ${challenge.startDate} to ${challenge.endDate}, ${challenge.timeZone}.`);
console.log(`Fingerprint of the names, their order, the dates and the code: ${fingerprint}`);
const was = before();
console.log(was ? `Already there: ${inWords(was)}` : "Nothing is there yet: this would be the first release.");

if (process.argv.includes("--check")) {
  console.log("\nThe settings are ready. Nothing was changed.");
  process.exit(0);
}

// --- A copy first, kept inside Convex ----------------------------------------------------------------
if (was) {
  const copy = attempt("export");
  console.log(
    copy.ok
      ? "A copy of the data was made first. It is in the Convex dashboard."
      : /permission/i.test(copy.said)
        ? "No copy was made first: this key may not make one (deployment:backups:create). The release goes on, as it never changes a record. To be sure, make a copy in the Convex dashboard before a release."
        : `No copy could be made first; the release goes on, as it never changes a record.\n${copy.said}`,
  );
}

// --- The app and its functions --------------------------------------------------------------------
console.log(`\nReleasing to ${target}. This takes about half a minute.`);
const { FAMILY_NAMES: _names, FAMILY_CODE: _code, ...buildEnv } = process.env;
const deployed = spawnSync("npx", ["--no-install", "@convex-dev/static-hosting", "deploy"], { encoding: "utf8", env: buildEnv, maxBuffer: 64 * 1024 * 1024 });
if (deployed.status !== 0) stop(`the app was not deployed.\n${discreet(`${deployed.stdout}\n${deployed.stderr}`)}`);
console.log("The app and its functions are deployed.");

const urls = JSON.parse(convex("run", "--component", "staticHosting", "lib:getUrls", "{}")) as { siteUrl: string; cloudUrl: string };
const secrets = [key, key.split("|")[1] ?? key, ...(target === "production" ? [challenge.code, ...challenge.participants.filter((n) => n.includes(" "))] : [])];
for (const file of readdirSync("dist", { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const text = readFileSync(join(file.parentPath, file.name), "latin1");
  if (secrets.some((s) => text.includes(s))) stop(`something private is inside the app's own files (${file.name}). If it is a key or the code, replace it now.`);
}
console.log("Nothing private is inside the app's files.");
// The page's own policy, which the browser enforces: the one database it may talk to.
const allowed = /connect-src ([^;]+);/.exec(readFileSync("dist/index.html", "utf8").replaceAll("&#39;", "'"))?.[1];
if (allowed !== `'self' ${urls.cloudUrl} ${urls.cloudUrl.replace("https:", "wss:")}`) stop("the app is not pointed at this deployment, and only this one.");
console.log(`The app talks to the ${target} database and no other.`);

// --- The challenge --------------------------------------------------------------------------------
convex("run", "setup:configure", JSON.stringify(challenge));
const status = (): Status => JSON.parse(convex("run", "setup:status", JSON.stringify({ slug: challenge.slug }))) as Status;
if (target === "development" && status().activities === 0) await addSampleWorkouts(urls.cloudUrl, challenge);

const problems = await lookAsAPhone(urls.cloudUrl, challenge);
if (problems.length > 0) stop(`the app is released, but not right:\n- ${problems.join("\n- ")}`);
console.log("The family link opens, with the right people, order, dates and animals. Without it, nothing is shown.");

const now = status();
console.log(`\nThe ${target} site: ${urls.siteUrl}`);
console.log(`Challenge: ${now.startDate} to ${now.endDate}, ${now.timeZone}`);
console.log(inWords(now));
if (was && now.activities < was.activities) console.log("There are fewer activities than before the release. That is right only if someone deleted one just now.");
if (target === "production" && dayIn(now.timeZone, Date.now()) < now.startDate && now.activities + now.deleted > 0) {
  stop("the challenge has not begun, but there are activities in it. The release is live; clear these before the first day.");
}
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `site=${urls.siteUrl}\n`);
