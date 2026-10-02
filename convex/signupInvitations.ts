import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { appError } from "./lib/errors";
import { authedMutation, authedQuery, requireAdmin } from "./lib/functions";
import { getProfileByAuthId } from "./lib/profiles";
import { enforceRateLimit } from "./lib/rateLimit";
import { generateToken } from "./lib/tokens";

const SIGNUP_INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PENDING = 50;

/**
 * Returns the invitation if it can still be used to create an account.
 */
export async function getUsableSignupInvitation(
  ctx: QueryCtx,
  token: string,
  now: number,
) {
  const invitation = await ctx.db
    .query("signupInvitations")
    .withIndex("by_token", (q) => q.eq("token", token))
    .unique();
  if (!invitation || invitation.usedBy || invitation.expiresAt <= now) {
    return null;
  }
  return invitation;
}

/**
 * Creates a single-use link to create an account, for people who are not
 * (yet) in any group. Admin only.
 */
export const create = authedMutation({
  args: {},
  returns: v.object({ token: v.string(), expiresAt: v.number() }),
  handler: async (ctx) => {
    requireAdmin(ctx.user);
    await enforceRateLimit(ctx, "createInvitation", ctx.user._id);
    const pending = await ctx.db
      .query("signupInvitations")
      .withIndex("by_createdBy", (q) => q.eq("createdBy", ctx.user._id))
      .take(MAX_PENDING);
    if (pending.length >= MAX_PENDING) {
      // Drop the oldest link rather than failing.
      await ctx.db.delete("signupInvitations", pending[0]._id);
    }
    const token = generateToken();
    const expiresAt = Date.now() + SIGNUP_INVITATION_TTL_MS;
    await ctx.db.insert("signupInvitations", {
      token,
      createdBy: ctx.user._id,
      expiresAt,
    });
    return { token, expiresAt };
  },
});

/**
 * The admin's unused, unexpired sign-up links, newest first.
 */
export const listPending = authedQuery({
  args: { now: v.number() },
  returns: v.array(
    v.object({
      _id: v.id("signupInvitations"),
      token: v.string(),
      expiresAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    const invitations = await ctx.db
      .query("signupInvitations")
      .withIndex("by_createdBy", (q) => q.eq("createdBy", ctx.user._id))
      .order("desc")
      .take(MAX_PENDING);
    return invitations
      .filter((i) => !i.usedBy && i.expiresAt > args.now)
      .map(({ _id, token, expiresAt }) => ({ _id, token, expiresAt }));
  },
});

export const revoke = authedMutation({
  args: { invitationId: v.id("signupInvitations") },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    const invitation = await ctx.db.get("signupInvitations", args.invitationId);
    if (!invitation || invitation.createdBy !== ctx.user._id) {
      throw appError("NOT_FOUND", "Invitation not found.");
    }
    await ctx.db.delete("signupInvitations", invitation._id);
    return null;
  },
});

/**
 * Whether a sign-up link can be used. `now` comes from the client because
 * queries must not read the clock.
 */
export const preview = query({
  args: { token: v.string(), now: v.number() },
  returns: v.object({ valid: v.boolean() }),
  handler: async (ctx, args) => {
    return {
      valid:
        (await getUsableSignupInvitation(ctx, args.token, args.now)) !== null,
    };
  },
});

/**
 * Marks a sign-up link as used by the account just created.
 */
export const consume = internalMutation({
  args: { token: v.string(), authId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const invitation = await getUsableSignupInvitation(
      ctx,
      args.token,
      Date.now(),
    );
    const user = await getProfileByAuthId(ctx, args.authId);
    if (invitation && user) {
      await ctx.db.patch("signupInvitations", invitation._id, {
        usedBy: user._id,
      });
    }
    return null;
  },
});
