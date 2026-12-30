import { v } from "convex/values";
import { MAX_PICTURE_BYTES, plainPicture } from "../shared/picture";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { findAccess, refuse, requireMe } from "./lib/access";
import { avatar } from "./schema";

/**
 * Profile pictures. They are kept in the family's own records and answered only to a phone that holds
 * a key, like everything else. None has a web address, so there is no link to one that could get out.
 */

const takeDown = async (ctx: MutationCtx, participantId: Id<"participants">): Promise<void> => {
  const old = await ctx.db
    .query("pictures")
    .withIndex("by_participant", (q) => q.eq("participantId", participantId))
    .collect();
  for (const picture of old) await ctx.db.delete(picture._id);
};

/** One picture, for a phone in its family. Null to anyone else, and once it has been replaced. */
export const get = query({
  args: { token: v.string(), id: v.id("pictures") },
  returns: v.union(v.null(), v.bytes()),
  handler: async (ctx, { token, id }) => {
    const access = await findAccess(ctx, token);
    if (!access) return null;
    const picture = await ctx.db.get(id);
    return picture && picture.challengeId === access.challenge._id ? picture.jpeg : null;
  },
});

/** Your own picture. The one before is replaced in the same step, so it is there until this one is. */
export const save = mutation({
  args: { token: v.string(), picture: v.bytes() },
  returns: v.null(),
  handler: async (ctx, { token, picture }) => {
    const { meId, challenge } = await requireMe(ctx, token);
    const jpeg = picture.byteLength <= MAX_PICTURE_BYTES ? plainPicture(new Uint8Array(picture)) : null;
    if (!jpeg) throw refuse("invalid", "That picture could not be used. Try another one.");
    await takeDown(ctx, meId);
    await ctx.db.patch(meId, { picture: await ctx.db.insert("pictures", { challengeId: challenge._id, participantId: meId, jpeg: jpeg.buffer }) });
    return null;
  },
});

/** One of the animals instead. A picture that was there is deleted. */
export const chooseAnimal = mutation({
  args: { token: v.string(), animal: avatar },
  returns: v.null(),
  handler: async (ctx, { token, animal }) => {
    const { meId } = await requireMe(ctx, token);
    await takeDown(ctx, meId);
    await ctx.db.patch(meId, { avatar: animal, picture: undefined });
    return null;
  },
});
