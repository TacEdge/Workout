import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { addDays, dayIn, dayRange } from "../shared/dates";
import type { ActivityType, Effort } from "../shared/model";
import type { EXAMPLE } from "./example";

/** [days after the start, who, what, minutes, effort, note]: people by their place in the family. */
const WEEK: [number, number[], ActivityType, number, Effort?, string?][] = [
  [0, [0, 1, 3, 5], "walking", 45, "easy", "Up the hill behind the bach"],
  [0, [4], "sports", 60],
  [0, [2], "walking", 30],
  [1, [3, 4], "cycling", 45],
  [1, [0], "swimming", 30, "moderate"],
  [1, [2], "stretching", 15],
  [2, [0, 1, 2, 3, 4, 5], "sports", 60, undefined, "Backyard cricket"],
  [2, [1], "strength", 45, "hard"],
  [3, [0], "running", 30, "moderate"],
  [3, [2, 5], "swimming", 45],
  [4, [1], "cycling", 90],
  [4, [3], "running", 15],
];

/**
 * A few days of invented workouts for the development site, recorded the way a phone records them.
 * Never used for the real challenge, which begins empty.
 */
export const addSampleWorkouts = async (url: string, challenge: typeof EXAMPLE): Promise<void> => {
  const client = new ConvexHttpClient(url);
  const random = (): string => crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
  const token = random();
  await client.mutation(api.family.join, { code: challenge.code, token });
  const family = await client.query(api.family.snapshot, { token });
  if (!family) throw new Error("The sample phone could not sign in.");
  const ids = family.participants.map((p) => p.id as Id<"participants">);
  const today = dayIn(challenge.timeZone, Date.now());
  const past = new Set(dayRange(challenge.startDate, today));
  for (const [after, who, type, minutes, effort, note] of WEEK) {
    const date = addDays(challenge.startDate, after);
    const participantIds = who.flatMap((i) => ids[i] ?? []);
    const [first] = participantIds;
    if (!past.has(date) || !first) continue;
    await client.mutation(api.family.chooseProfile, { token, participantId: first });
    await client.mutation(api.activities.add, {
      token,
      clientKey: random().slice(0, 32),
      recordedBy: first,
      participantIds,
      date,
      type,
      minutes,
      mode: participantIds.length > 1 ? "family" : "individual",
      effort: effort ?? null,
      note: note ?? null,
    });
  }
  await client.mutation(api.family.leave, { token });
};
