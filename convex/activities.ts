import { v } from "convex/values";
import { dayIn } from "../shared/dates";
import { inputProblem, mayCorrect, tidyNote, type ActivityInput } from "../shared/model";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { refuse, requireMe } from "./lib/access";
import { activityType, effort, mode } from "./schema";

const fields = {
  date: v.string(),
  type: activityType,
  minutes: v.number(),
  mode,
  participantIds: v.array(v.id("participants")),
  effort: v.union(v.null(), effort),
  note: v.union(v.null(), v.string()),
};

type Fields = ActivityInput & { participantIds: Id<"participants">[] };

/** The same rules as the form, decided again here on the server's own clock. */
const checked = async (ctx: MutationCtx, challenge: Doc<"challenges">, input: Fields) => {
  const note = tidyNote(input.note) ?? undefined;
  const problem = inputProblem({ ...input, note: note ?? null }, challenge, dayIn(challenge.timeZone, Date.now()));
  if (problem) throw refuse("invalid", problem);
  for (const id of input.participantIds) {
    const participant = await ctx.db.get(id);
    if (!participant || participant.challengeId !== challenge._id) {
      throw refuse("not-allowed", "Someone in this activity is not in this family.");
    }
  }
  return {
    date: input.date,
    type: input.type,
    minutes: input.minutes,
    mode: input.mode,
    participantIds: input.participantIds,
    effort: input.effort ?? undefined,
    note,
  };
};

const findLive = async (
  ctx: MutationCtx,
  challenge: Doc<"challenges">,
  id: Id<"activities">,
): Promise<Doc<"activities">> => {
  const activity = await ctx.db.get(id);
  if (!activity || activity.challengeId !== challenge._id || activity.deletedAt !== undefined) {
    throw refuse("gone", "This activity has already been deleted.");
  }
  return activity;
};

/**
 * Record a session once. Sending the same `clientKey` again returns the first one, unchanged.
 * `recordedBy` is who was using the phone when it was entered, which matters when it waited for a
 * signal and the phone has changed hands since.
 */
export const add = mutation({
  args: { token: v.string(), clientKey: v.string(), recordedBy: v.id("participants"), ...fields },
  returns: v.id("activities"),
  handler: async (ctx, { token, clientKey, recordedBy, ...input }) => {
    const { challenge } = await requireMe(ctx, token);
    const recorder = await ctx.db.get(recordedBy);
    if (!recorder || recorder.challengeId !== challenge._id) throw refuse("not-allowed", "That profile is not in this family.");
    if (clientKey.length < 16 || clientKey.length > 64) throw refuse("invalid", "This activity could not be saved. Try again.");
    const already = await ctx.db
      .query("activities")
      .withIndex("by_client_key", (q) => q.eq("challengeId", challenge._id).eq("clientKey", clientKey))
      .unique();
    if (already) return already._id;
    return await ctx.db.insert("activities", {
      ...(await checked(ctx, challenge, input)),
      challengeId: challenge._id,
      clientKey,
      recordedBy,
      createdAt: Date.now(),
      highFives: [],
    });
  },
});

export const edit = mutation({
  args: { token: v.string(), id: v.id("activities"), ...fields },
  returns: v.null(),
  handler: async (ctx, { token, id, ...input }) => {
    const { challenge, meId } = await requireMe(ctx, token);
    const activity = await findLive(ctx, challenge, id);
    if (!mayCorrect(activity, meId)) {
      throw refuse("not-allowed", "Only someone in this activity, or whoever recorded it, can change it.");
    }
    const next = await checked(ctx, challenge, input);
    await ctx.db.patch(id, {
      ...next,
      // Nobody gives themselves a high five by being added afterwards.
      highFives: activity.highFives.filter((p) => !next.participantIds.includes(p)),
      updatedAt: Date.now(),
      updatedBy: meId,
    });
    return null;
  },
});

/** Delete a session for everyone in it. Repeating it changes nothing. */
export const remove = mutation({
  args: { token: v.string(), id: v.id("activities") },
  returns: v.null(),
  handler: async (ctx, { token, id }) => {
    const { challenge, meId } = await requireMe(ctx, token);
    const activity = await ctx.db.get(id);
    if (!activity || activity.challengeId !== challenge._id || activity.deletedAt !== undefined) return null;
    if (!mayCorrect(activity, meId)) {
      throw refuse("not-allowed", "Only someone in this activity, or whoever recorded it, can delete it.");
    }
    await ctx.db.patch(id, { deletedAt: Date.now(), updatedAt: Date.now(), updatedBy: meId });
    return null;
  },
});

/** Give or take back a high five, on someone else's workout. */
export const highFive = mutation({
  args: { token: v.string(), id: v.id("activities"), on: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { token, id, on }) => {
    const { challenge, meId } = await requireMe(ctx, token);
    const activity = await findLive(ctx, challenge, id);
    if (activity.participantIds.includes(meId)) throw refuse("not-allowed", "High fives are for each other.");
    const others = activity.highFives.filter((p) => p !== meId);
    if (on === activity.highFives.includes(meId)) return null;
    await ctx.db.patch(id, { highFives: on ? [...others, meId] : others });
    return null;
  },
});
