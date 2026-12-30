import { v } from "convex/values";
import { AVATARS, MIN_CODE, tidyCode } from "../shared/model";
import { daysBetween, isDay } from "../shared/dates";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery } from "./_generated/server";
import { hashCode } from "./lib/access";

/**
 * Run by the deployment, never by the app: these are internal, so only someone holding the
 * deployment's own key can call them. Their answers are counts, so a public build log shows no
 * names and no code.
 */

const MAX_DAYS = 92;

/**
 * Create the challenge, or bring an existing one (same `slug`) up to date. It never adds, changes
 * or removes a recorded workout, so it is safe on every deployment.
 */
export const configure = internalMutation({
  args: {
    slug: v.string(),
    name: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    timeZone: v.string(),
    participants: v.array(v.string()),
    code: v.string(),
  },
  returns: v.object({ created: v.boolean(), participants: v.number(), activities: v.number() }),
  handler: async (ctx, args) => {
    const names = args.participants.map((n) => n.trim()).filter(Boolean);
    if (!args.slug.trim() || !args.name.trim()) throw new Error("The challenge needs a slug and a name.");
    if (!isDay(args.startDate) || !isDay(args.endDate)) throw new Error("Dates are written YYYY-MM-DD.");
    const length = daysBetween(args.startDate, args.endDate) + 1;
    if (length < 1 || length > MAX_DAYS) throw new Error(`A challenge runs for 1 to ${MAX_DAYS} days.`);
    new Intl.DateTimeFormat("en-GB", { timeZone: args.timeZone }); // throws on an unknown zone
    if (names.length < 2 || names.length > AVATARS.length) {
      throw new Error(`A challenge has 2 to ${AVATARS.length} participants.`);
    }
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) throw new Error("Two participants share a name.");
    const code = tidyCode(args.code);
    if (code.length < MIN_CODE) throw new Error(`The family code needs at least ${MIN_CODE} letters and numbers.`);
    const codeHash = await hashCode(code);

    const other = await ctx.db
      .query("challenges")
      .withIndex("by_code", (q) => q.eq("codeHash", codeHash))
      .unique();
    if (other && other.slug !== args.slug) throw new Error("Another challenge already uses this family code.");

    const details = {
      name: args.name.trim(),
      startDate: args.startDate,
      endDate: args.endDate,
      timeZone: args.timeZone,
      codeHash,
    };
    const existing = await ctx.db
      .query("challenges")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
    let challengeId: Id<"challenges">;
    if (existing) {
      challengeId = existing._id;
      await ctx.db.patch(challengeId, details);
    } else {
      challengeId = await ctx.db.insert("challenges", { slug: args.slug, ...details });
    }

    // People are matched by their place in the list, so correcting a spelling keeps their records.
    const people = await ctx.db
      .query("participants")
      .withIndex("by_challenge", (q) => q.eq("challengeId", challengeId))
      .collect();
    if (names.length < people.length) {
      throw new Error("The list is shorter than before. Removing someone would strand their records.");
    }
    // So the same names in another order would hand each person someone else's records.
    const placeOf = new Map(people.map((p, place) => [p.name.toLowerCase(), place]));
    if (names.some((n, place) => (placeOf.get(n.toLowerCase()) ?? place) !== place)) {
      throw new Error("The names are in a different order than before. Keep the order, or records would change hands.");
    }
    for (const [order, name] of names.entries()) {
      const person = people[order];
      const avatar = AVATARS[order];
      if (!avatar) continue;
      if (!person) await ctx.db.insert("participants", { challengeId, name, avatar, order });
      else if (person.name !== name) await ctx.db.patch(person._id, { name });
    }

    const activities = await ctx.db
      .query("activities")
      .withIndex("by_challenge", (q) => q.eq("challengeId", challengeId).eq("deletedAt", undefined))
      .collect();
    // A refusal undoes everything above: a change here is made whole or not at all.
    if (activities.some((a) => a.date < args.startDate || a.date > args.endDate)) {
      throw new Error("Those dates leave out a day that already has an activity.");
    }
    return { created: !existing, participants: names.length, activities: activities.length };
  },
});

/** Sign every phone out, for use with a new family code when a link has gone astray. Records stay. */
export const signOutEveryone = internalMutation({
  args: { slug: v.string() },
  returns: v.object({ devices: v.number() }),
  handler: async (ctx, { slug }) => {
    const challenge = await ctx.db
      .query("challenges")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!challenge) throw new Error("No challenge has that slug.");
    const devices = await ctx.db
      .query("devices")
      .withIndex("by_challenge", (q) => q.eq("challengeId", challenge._id))
      .collect();
    for (const device of devices) await ctx.db.delete(device._id);
    return { devices: devices.length };
  },
});

/** Counts only, to confirm a release: is it configured, and is it clean? */
export const status = internalQuery({
  args: { slug: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      startDate: v.string(),
      endDate: v.string(),
      timeZone: v.string(),
      participants: v.number(),
      devices: v.number(),
      goals: v.number(),
      activities: v.number(),
      deleted: v.number(),
    }),
  ),
  handler: async (ctx, { slug }) => {
    const challenge = await ctx.db
      .query("challenges")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!challenge) return null;
    const participants = await ctx.db
      .query("participants")
      .withIndex("by_challenge", (q) => q.eq("challengeId", challenge._id))
      .collect();
    const devices = await ctx.db
      .query("devices")
      .withIndex("by_challenge", (q) => q.eq("challengeId", challenge._id))
      .collect();
    const activities = await ctx.db
      .query("activities")
      .withIndex("by_challenge", (q) => q.eq("challengeId", challenge._id))
      .collect();
    const live = activities.filter((a) => a.deletedAt === undefined).length;
    return {
      startDate: challenge.startDate,
      endDate: challenge.endDate,
      timeZone: challenge.timeZone,
      participants: participants.length,
      devices: devices.length,
      goals: participants.filter((p) => p.goal).length,
      activities: live,
      deleted: activities.length - live,
    };
  },
});
