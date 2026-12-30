/**
 * What a release is for, read from the environment and checked before anything is touched.
 *
 * This repository's logs may be public: nothing here prints a key, a name or the family code.
 */
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { TRY_OUT } from "../dev/example";
import { AVATARS, MIN_CODE, tidyCode } from "../shared/model";

export type Target = "development" | "production";
export type Family = typeof TRY_OUT;

const KIND: Record<Target, string> = { development: "dev:", production: "prod:" };

export const stop = (message: string): never => {
  console.error(`\nStopped: ${message}`);
  process.exit(1);
};

export interface Settings {
  target: Target;
  key: string;
  challenge: Family;
  /**
   * Shows whether the names, their order, the dates and the code are exactly the ones intended, without
   * giving any of them away: it is keyed by the family code, so only someone who has the code can work it out.
   */
  fingerprint: string;
}

export const fingerprintOf = ({ participants, startDate, endDate, timeZone, code }: Family): string =>
  createHmac("sha256", tidyCode(code)).update(JSON.stringify([participants, startDate, endDate, timeZone])).digest("hex").slice(0, 12);

/** Everything wrong with the settings, in words, so all of it can be put right at once. */
export const settingsFrom = (target: Target, env: NodeJS.ProcessEnv, file: string): Settings | { problems: string[] } => {
  const problems: string[] = [];
  const key = env.CONVEX_DEPLOY_KEY ?? "";
  if (!key) problems.push("CONVEX_DEPLOY_KEY is empty. Check the secret's name and that it belongs to this workflow's environment.");
  else if (!key.startsWith(KIND[target])) {
    const [kind = ""] = key.split(":");
    problems.push(`This is ${target}, but the key is ${/^(dev|prod|preview|project)$/.test(kind) ? `a "${kind}" key` : "of a kind not recognised"}.`);
  }
  let challenge = TRY_OUT;
  if (target === "production") {
    const participants = (env.FAMILY_NAMES ?? "").split(/[,\n]/).map((n) => n.trim()).filter(Boolean);
    const code = (env.FAMILY_CODE ?? "").trim();
    const tidied = tidyCode(code);
    if (participants.length === 0) problems.push("FAMILY_NAMES is missing: the family's names, in order, with commas between.");
    else if (participants.length < 2 || participants.length > AVATARS.length) problems.push(`FAMILY_NAMES has ${participants.length} names; a challenge has 2 to ${AVATARS.length}.`);
    if (!code) problems.push("FAMILY_CODE is missing.");
    else if (tidied.length < MIN_CODE) problems.push(`FAMILY_CODE is shorter than ${MIN_CODE} letters and numbers.`);
    else if (new Set(tidied).size < 6) problems.push("FAMILY_CODE is too easy to guess. Use letters and numbers chosen at random.");
    else if (tidied === tidyCode(TRY_OUT.code)) problems.push("FAMILY_CODE is the development site's code, which is public. Choose another.");
    challenge = { ...(JSON.parse(file) as Omit<Family, "participants" | "code">), participants, code };
  }
  return problems.length > 0 ? { problems } : { target, key, challenge, fingerprint: fingerprintOf(challenge) };
};

export const readSettings = (target: string | undefined): Settings => {
  if (target !== "development" && target !== "production") return stop('say which: "development" or "production".');
  const settings = settingsFrom(target, process.env, readFileSync("challenge.json", "utf8"));
  return "problems" in settings ? stop(`the ${target} settings are not ready. Nothing was changed.\n- ${settings.problems.join("\n- ")}`) : settings;
};

/** Convex's own command line, with whatever it says kept discreet. */
export const convexFor = ({ key, challenge, target }: Settings) => {
  /** Whatever a tool says, without the private parts: secrets, and the lines naming the Convex account. */
  const discreet = (text: string): string =>
    [key, challenge.code, ...(target === "production" ? challenge.participants : [])]
      .reduce((t, secret) => t.replaceAll(secret, "[private]"), text)
      .split("\n")
      .filter((line) => !/▌|dashboard\.convex\.dev/.test(line))
      .join("\n");
  const attempt = (...args: string[]): { ok: boolean; out: string; said: string } => {
    const result = spawnSync(process.execPath, ["node_modules/convex/bin/main.js", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    return { ok: result.status === 0, out: result.stdout.trim(), said: discreet(result.stderr || result.stdout) };
  };
  const convex = (...args: string[]): string => {
    const { ok, out, said } = attempt(...args);
    return ok ? out : stop(`"convex ${args[0]} ${args.find((a) => a.includes(":")) ?? ""}" did not work.\n${said}`);
  };
  return { discreet, attempt, convex };
};

export interface Status {
  startDate: string;
  endDate: string;
  timeZone: string;
  participants: number;
  devices: number;
  goals: number;
  activities: number;
  deleted: number;
}

export const inWords = (s: Status): string =>
  `People: ${s.participants}. Phones signed in: ${s.devices}. Goals: ${s.goals}. Activities: ${s.activities}. Deleted activities: ${s.deleted}.`;
