import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import type { Snapshot } from "../shared/model";
import type { Family } from "./settings";

const random = (): string => crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
const refused = async (work: Promise<unknown>): Promise<boolean> => work.then(() => false, () => true);

/**
 * Opens the released family link the way a phone does, looks, and leaves again. It chooses no profile and
 * records nothing, so the family's data is exactly as it was. Returns what is wrong, never saying a name.
 */
export const lookAsAPhone = async (url: string, family: Family): Promise<string[]> => {
  const client = new ConvexHttpClient(url);
  const wrong: string[] = [];
  const must = (ok: boolean, what: string): void => {
    if (!ok) wrong.push(what);
  };

  // A stranger, with a key of their own making but no code.
  const stranger = random();
  must((await client.query(api.family.snapshot, { token: stranger })) === null, "someone without the code was shown something");
  must(await refused(client.mutation(api.family.join, { code: "0000-0000-0000", token: stranger })), "a wrong code was let in");
  must(await refused(client.mutation(api.family.setGoal, { token: stranger, goal: null })), "someone without the code could write");
  const status = makeFunctionReference<"query">("setup:status");
  must(await refused(client.query(status, { slug: "nothing-by-this-name" })), "the set-up functions can be called from outside");

  // A phone with the family link.
  const token = random();
  await client.mutation(api.family.join, { code: family.code, token });
  try {
    const seen: Snapshot | null = await client.query(api.family.snapshot, { token });
    if (!seen) return [...wrong, "the family link did not open"];
    const { challenge, participants, meId } = seen;
    must(participants.length === family.participants.length, "the number of people is wrong");
    must(participants.every((p, i) => p.name === family.participants[i]), "a name, or the order of the names, is wrong");
    must(new Set(participants.map((p) => p.avatar)).size === participants.length, "two people share an animal");
    must(challenge.startDate === family.startDate && challenge.endDate === family.endDate && challenge.timeZone === family.timeZone, "the dates or time zone are wrong");
    must(meId === null, "a new phone already has a profile");
    const [first] = participants;
    if (first) {
      const entry = {
        token, clientKey: random().slice(0, 32), recordedBy: first.id as Id<"participants">, participantIds: [first.id as Id<"participants">],
        date: family.startDate, type: "walking" as const, minutes: 30, mode: "individual" as const, effort: null, note: null,
      };
      must(await refused(client.mutation(api.activities.add, entry)), "an activity was taken before anyone was chosen");
    }
  } finally {
    await client.mutation(api.family.leave, { token });
  }
  must((await client.query(api.family.snapshot, { token })) === null, "a phone that signed out could still see the family");
  return wrong;
};
