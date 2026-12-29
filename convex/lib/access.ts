import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

/**
 * Who may see and change the family's records.
 *
 * The family link carries a code. A phone that presents it is given a place in `devices` under a
 * random key only that phone holds, and every other request must carry that key. Without it the
 * server answers nothing at all: no names, no activities, not even the challenge's own name.
 */

export type Refusal = "signed-out" | "wrong-code" | "choose-profile" | "not-allowed" | "invalid" | "gone";

export const refuse = (code: Refusal, message: string): ConvexError<{ code: Refusal; message: string }> =>
  new ConvexError({ code, message });

export const sha256 = async (text: string): Promise<string> => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

export const hashCode = (tidiedCode: string): Promise<string> => sha256(`tacedge-workout:code:${tidiedCode}`);
export const hashToken = (token: string): Promise<string> => sha256(`tacedge-workout:device:${token}`);

export interface Access {
  device: Doc<"devices">;
  challenge: Doc<"challenges">;
}

export const findAccess = async (ctx: QueryCtx, token: string): Promise<Access | null> => {
  const tokenHash = await hashToken(token);
  const device = await ctx.db
    .query("devices")
    .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
    .unique();
  if (!device) return null;
  const challenge = await ctx.db.get(device.challengeId);
  return challenge ? { device, challenge } : null;
};

export const requireAccess = async (ctx: QueryCtx | MutationCtx, token: string): Promise<Access> => {
  const access = await findAccess(ctx, token);
  if (!access) throw refuse("signed-out", "Open your family link again to continue.");
  return access;
};

/** Access, and the profile this phone is using. */
export const requireMe = async (
  ctx: MutationCtx,
  token: string,
): Promise<Access & { meId: Id<"participants"> }> => {
  const access = await requireAccess(ctx, token);
  if (!access.device.participantId) throw refuse("choose-profile", "Choose who you are first.");
  return { ...access, meId: access.device.participantId };
};
