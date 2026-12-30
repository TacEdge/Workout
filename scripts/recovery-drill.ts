/**
 * Proves the way back: copy everything, do some damage, restore the copy, and check that every record is
 * as it was. It runs Convex's own server on this machine, so it needs no key and touches neither site.
 * The steps are the ones in docs/deploy.md for the real thing.
 *
 *   node --import tsx scripts/recovery-drill.ts          (writes .env.local, so not where you develop)
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { addSampleWorkouts } from "../dev/sample";
import type { Snapshot } from "../shared/model";
import { settingsFrom, stop } from "./settings";

const { CONVEX_DEPLOY_KEY: _key, ...rest } = process.env;
const env = { ...rest, CONVEX_AGENT_MODE: "anonymous" };
const TOOL = "node_modules/convex/bin/main.js";
const convex = (...args: string[]): string => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [TOOL, ...args], { encoding: "utf8", env });
  return status === 0 ? stdout : stop(`"convex ${args[0]}" did not work.\n${stderr}${stdout}`);
};

convex("dev", "--once"); // fetches the server, starts it, and gives it the app's functions
const url = /^\w*CONVEX_URL=(http:\/\/127\.0\.0\.1:\d+)/m.exec(readFileSync(".env.local", "utf8"))?.[1] ?? stop("the server is not on this machine.");
const server = spawn(process.execPath, [TOOL, "dev"], { env, stdio: "ignore" });
process.on("exit", () => server.kill());
for (let tries = 0; !(await fetch(`${url}/version`).then((r) => r.ok, () => false)); tries++) {
  if (tries > 60) stop("the server did not start.");
  await new Promise((r) => setTimeout(r, 500));
}

const settings = settingsFrom("development", { CONVEX_DEPLOY_KEY: "dev:drill|none" }, readFileSync("challenge.json", "utf8"));
if ("problems" in settings) stop(settings.problems.join("\n"));
else {
  const { challenge } = settings;
  convex("run", "setup:configure", JSON.stringify(challenge));
  await addSampleWorkouts(url, challenge);

  const client = new ConvexHttpClient(url);
  const token = crypto.randomUUID() + crypto.randomUUID();
  await client.mutation(api.family.join, { code: challenge.code, token });
  // Someone has a photo too: it has to come back as it was.
  const [someone] = ((await client.query(api.family.snapshot, { token })) ?? stop("the family could not be read.")).participants;
  await client.mutation(api.family.chooseProfile, { token, participantId: someone?.id as Id<"participants"> });
  await client.mutation(api.pictures.save, { token, picture: new Uint8Array(readFileSync("dev/face.jpg")).buffer });
  const face = async (id: string | null | undefined): Promise<string> => {
    const jpeg = id ? await client.query(api.pictures.get, { token, id: id as Id<"pictures"> }) : null;
    return jpeg ? Buffer.from(jpeg).toString("base64") : stop("the photo could not be read.");
  };
  const see = async (): Promise<Snapshot> => (await client.query(api.family.snapshot, { token })) ?? stop("the family could not be read.");
  const count = (): string => convex("run", "setup:status", JSON.stringify({ slug: challenge.slug })).trim();

  const [before, counted] = [await see(), count()];
  const photo = await face(before.participants[0]?.picture);
  const folder = mkdtempSync(join(tmpdir(), "drill-"));
  const copy = join(folder, "copy.zip");
  convex("export", "--path", copy);
  console.log(`Copied: ${before.participants.length} people and ${before.activities.length} activities.`);

  // Damage, by the only means the app has: one activity rewritten, one added, one deleted.
  const [first, second] = before.activities.filter((a) => a.participantIds.length === 1);
  if (!first || !second) stop("the sample activities are missing, so this would prove nothing.");
  else {
    const as = (id: string | undefined) => client.mutation(api.family.chooseProfile, { token, participantId: id as Id<"participants"> });
    const person = first.participantIds[0] as Id<"participants">;
    const { date, type, mode, effort } = first;
    const fields = { date, type, mode, effort, participantIds: [person], note: "Damaged on purpose", minutes: 1 };
    await as(person);
    await client.mutation(api.activities.edit, { token, id: first.id as Id<"activities">, ...fields });
    await client.mutation(api.activities.add, { token, clientKey: crypto.randomUUID(), recordedBy: person, ...fields });
    await as(second.participantIds[0]);
    await client.mutation(api.activities.remove, { token, id: second.id as Id<"activities"> });
  }
  await client.mutation(api.family.chooseProfile, { token, participantId: someone?.id as Id<"participants"> });
  await client.mutation(api.pictures.chooseAnimal, { token, animal: "kea" });
  if (JSON.stringify((await see()).activities) === JSON.stringify(before.activities)) stop("nothing was damaged, so this would prove nothing.");
  console.log("Damaged: one rewritten, one added, one deleted, and a photo taken down.");

  convex("import", "--replace", "-y", copy);
  rmSync(folder, { recursive: true });
  const after = await see(); // the phone that was signed in still is
  if (JSON.stringify(after) !== JSON.stringify(before) || count() !== counted || (await face(after.participants[0]?.picture)) !== photo) stop("the restored records are not the same as the copied ones.");
  console.log("Restored: every person, activity and photo is exactly as it was, and phones are still signed in.");
}
server.kill();
process.exit(0);
