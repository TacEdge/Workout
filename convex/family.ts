import { v } from "convex/values";
import { goalLimits, MIN_CODE, tidyCode, type Snapshot } from "../shared/model";
import { daysBetween } from "../shared/dates";
import { mutation, query } from "./_generated/server";
import { findAccess, hashCode, hashToken, refuse, requireAccess, requireMe } from "./lib/access";
import { goalType } from "./schema";

/** Open the family link: exchange the code for a place on this phone. Safe to repeat. */
export const join = mutation({
  args: { code: v.string(), token: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, token }) => {
    // The phone makes its own key; a short one would be guessable, so it is refused.
    if (token.length < 32 || token.length > 128) throw refuse("invalid", "This phone could not be set up. Try again.");
    const tidied = tidyCode(code.slice(0, 64));
    const codeHash = tidied.length >= MIN_CODE ? await hashCode(tidied) : null;
    const challenge = codeHash
      ? await ctx.db
          .query("challenges")
          .withIndex("by_code", (q) => q.eq("codeHash", codeHash))
          .unique()
      : null;
    if (!challenge) throw refuse("wrong-code", "That code does not match. Check it and try again.");

    const tokenHash = await hashToken(token);
    const existing = await ctx.db
      .query("devices")
      .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
      .unique();
    if (!existing) await ctx.db.insert("devices", { challengeId: challenge._id, tokenHash });
    else if (existing.challengeId !== challenge._id) {
      await ctx.db.patch(existing._id, { challengeId: challenge._id, participantId: undefined });
    }
    return null;
  },
});

/** Everything the app shows, live. Null when this phone has no access. */
export const snapshot = query({
  args: { token: v.string() },
  handler: async (ctx, { token }): Promise<Snapshot | null> => {
    const access = await findAccess(ctx, token);
    if (!access) return null;
    const { challenge, device } = access;
    const participants = await ctx.db
      .query("participants")
      .withIndex("by_challenge", (q) => q.eq("challengeId", challenge._id))
      .collect();
    const activities = await ctx.db
      .query("activities")
      .withIndex("by_challenge", (q) => q.eq("challengeId", challenge._id).eq("deletedAt", undefined))
      .collect();
    return {
      challenge: {
        id: challenge._id,
        name: challenge.name,
        startDate: challenge.startDate,
        endDate: challenge.endDate,
        timeZone: challenge.timeZone,
      },
      meId: device.participantId ?? null,
      participants: participants.map((p) => ({
        id: p._id,
        name: p.name,
        avatar: p.avatar,
        picture: p.picture ?? null,
        goal: p.goal ?? null,
        joined: p.joinedAt !== undefined,
      })),
      activities: activities.map((a) => ({
        id: a._id,
        date: a.date,
        type: a.type,
        minutes: a.minutes,
        mode: a.mode,
        participantIds: a.participantIds,
        effort: a.effort ?? null,
        note: a.note ?? null,
        recordedBy: a.recordedBy,
        createdAt: a.createdAt,
        clientKey: a.clientKey,
        highFives: a.highFives,
      })),
    };
  },
});

export const chooseProfile = mutation({
  args: { token: v.string(), participantId: v.id("participants") },
  returns: v.null(),
  handler: async (ctx, { token, participantId }) => {
    const { device, challenge } = await requireAccess(ctx, token);
    const participant = await ctx.db.get(participantId);
    if (!participant || participant.challengeId !== challenge._id) throw refuse("not-allowed", "That profile is not in this family.");
    if (device.participantId !== participantId) await ctx.db.patch(device._id, { participantId });
    if (participant.joinedAt === undefined) await ctx.db.patch(participantId, { joinedAt: Date.now() });
    return null;
  },
});

/** Set, change or clear your own goal. Only the profile in use can be changed. */
export const setGoal = mutation({
  args: { token: v.string(), goal: v.union(v.null(), v.object({ type: goalType, target: v.number() })) },
  returns: v.null(),
  handler: async (ctx, { token, goal }) => {
    const { meId, challenge } = await requireMe(ctx, token);
    if (!goal) {
      await ctx.db.patch(meId, { goal: undefined });
      return null;
    }
    const { min, max } = goalLimits(goal.type, daysBetween(challenge.startDate, challenge.endDate) + 1);
    if (!Number.isInteger(goal.target) || goal.target < min || goal.target > max) {
      throw refuse("invalid", `Choose a goal between ${min} and ${max}.`);
    }
    await ctx.db.patch(meId, { goal: { ...goal, setAt: Date.now() } });
    return null;
  },
});

/** Take this phone out of the family. Its records stay. */
export const leave = mutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, { token }) => {
    const access = await findAccess(ctx, token);
    if (access) await ctx.db.delete(access.device._id);
    return null;
  },
});
