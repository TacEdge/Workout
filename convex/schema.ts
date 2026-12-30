import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { ACTIVITY_TYPES, AVATARS, EFFORTS, GOAL_TYPES, MODES } from "../shared/model";

export const activityType = v.union(...ACTIVITY_TYPES.map((t) => v.literal(t)));
export const effort = v.union(...EFFORTS.map((e) => v.literal(e)));
export const mode = v.union(...MODES.map((m) => v.literal(m)));
export const goalType = v.union(...GOAL_TYPES.map((g) => v.literal(g)));
export const avatar = v.union(...AVATARS.map((a) => v.literal(a)));

export default defineSchema({
  /** One family challenge. A new one is a new row with its own dates, people and family code. */
  challenges: defineTable({
    slug: v.string(),
    name: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    timeZone: v.string(),
    /** SHA-256 of the family code. The code itself is never stored. */
    codeHash: v.string(),
  })
    .index("by_slug", ["slug"])
    .index("by_code", ["codeHash"]),

  participants: defineTable({
    challengeId: v.id("challenges"),
    name: v.string(),
    /** The animal: what shows until there is a picture, and again when there is not. */
    avatar,
    picture: v.optional(v.id("pictures")),
    order: v.number(),
    goal: v.optional(v.object({ type: goalType, target: v.number(), setAt: v.number() })),
    joinedAt: v.optional(v.number()),
  }).index("by_challenge", ["challengeId", "order"]),

  /** A person's own picture: at most one each, small, and never given a web address. */
  pictures: defineTable({
    challengeId: v.id("challenges"),
    participantId: v.id("participants"),
    jpeg: v.bytes(),
  }).index("by_participant", ["participantId"]),

  /**
   * One row per session. A family workout is one row naming everyone in it, so correcting or
   * deleting it is a single change that cannot leave a duplicate or an orphan.
   */
  activities: defineTable({
    challengeId: v.id("challenges"),
    /** Made on the phone before the first attempt to save; saving the same key again changes nothing. */
    clientKey: v.string(),
    date: v.string(),
    type: activityType,
    minutes: v.number(),
    mode,
    participantIds: v.array(v.id("participants")),
    effort: v.optional(effort),
    note: v.optional(v.string()),
    recordedBy: v.id("participants"),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
    updatedBy: v.optional(v.id("participants")),
    highFives: v.array(v.id("participants")),
    /** Set when deleted. The row stays so a late retry cannot bring it back; nothing ever shows it. */
    deletedAt: v.optional(v.number()),
  })
    .index("by_challenge", ["challengeId", "deletedAt"])
    .index("by_client_key", ["challengeId", "clientKey"]),

  /** One phone or tablet that opened the family link. Holds the SHA-256 of its key, never the key. */
  devices: defineTable({
    challengeId: v.id("challenges"),
    tokenHash: v.string(),
    participantId: v.optional(v.id("participants")),
  })
    .index("by_token", ["tokenHash"])
    .index("by_challenge", ["challengeId"]),
});
