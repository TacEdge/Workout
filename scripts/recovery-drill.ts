/**
 * Proves the way back, on the development site only: copy everything, do some damage, restore the copy,
 * and check that every record is as it was. The steps are the ones in docs/deploy.md for the real thing.
 *
 *   node --import tsx scripts/recovery-drill.ts
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import type { Snapshot } from "../shared/model";
import { convexFor, readSettings, stop } from "./settings";

const settings = readSettings("development"); // refuses any key that is not a development key
const { challenge } = settings;
const { convex } = convexFor(settings);
const { cloudUrl } = JSON.parse(convex("run", "--component", "staticHosting", "lib:getUrls", "{}")) as { cloudUrl: string };

const client = new ConvexHttpClient(cloudUrl);
const token = crypto.randomUUID() + crypto.randomUUID();
await client.mutation(api.family.join, { code: challenge.code, token });
const see = async (): Promise<Snapshot> => (await client.query(api.family.snapshot, { token })) ?? stop("the family could not be read.");

const before = await see();
if (before.activities.length < 2) stop("there is too little on the development site for this to prove anything.");
const folder = mkdtempSync(join(tmpdir(), "drill-"));
const copy = join(folder, "copy.zip");
convex("export", "--path", copy);
console.log(`Copied: ${before.participants.length} people and ${before.activities.length} activities.`);

// Damage, by the only means the app has: one activity rewritten, one deleted, one added.
const [first, second] = before.activities.filter((a) => a.participantIds.length === 1);
if (!first || !second) stop("the sample activities are missing.");
else {
  const person = first.participantIds[0] as Id<"participants">;
  await client.mutation(api.family.chooseProfile, { token, participantId: person });
  const { date, type, mode, effort } = first;
  const fields = { date, type, mode, effort, participantIds: [person], note: "Damaged on purpose", minutes: 1 };
  await client.mutation(api.activities.edit, { token, id: first.id as Id<"activities">, ...fields });
  await client.mutation(api.activities.add, { token, clientKey: crypto.randomUUID(), recordedBy: person, ...fields });
  await client.mutation(api.family.chooseProfile, { token, participantId: second.participantIds[0] as Id<"participants"> });
  await client.mutation(api.activities.remove, { token, id: second.id as Id<"activities"> });
}
if (JSON.stringify((await see()).activities) === JSON.stringify(before.activities)) stop("nothing was damaged, so there is nothing to prove.");
console.log("Damaged: one rewritten, one deleted, one added.");

convex("import", "--replace", "-y", copy);
rmSync(folder, { recursive: true });
const after = await see(); // the phone that was signed in still is
if (JSON.stringify(after) !== JSON.stringify(before)) stop("the restored records are not the same as the copied ones.");
console.log("Restored: every person and activity is exactly as it was, and phones are still signed in.");
await client.mutation(api.family.leave, { token });
