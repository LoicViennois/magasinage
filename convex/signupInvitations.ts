import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { appError } from "./lib/errors";
import { authedMutation, authedQuery, requireAdmin } from "./lib/functions";
import { getProfileByAuthId } from "./lib/profiles";
import { enforceRateLimit } from "./lib/rateLimit";
import { generateToken } from "./lib/tokens";
import { cleanText } from "./lib/validation";

const SIGNUP_INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PENDING = 50;
const MAX_NAME_LENGTH = 80;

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
 * Creates a named, single-use link to create an account, for people who are
 * not (yet) in any group. Admin only.
 */
export const create = authedMutation({
  args: { name: v.string() },
  returns: v.object({ token: v.string(), expiresAt: v.number() }),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    const name = cleanText(args.name, "Name", { max: MAX_NAME_LENGTH });
    await enforceRateLimit(ctx, "createInvitation", ctx.user._id);
    const now = Date.now();
    // Oldest expiry first. Used and expired links are history and are kept.
    const pending = await ctx.db
      .query("signupInvitations")
      .withIndex("by_createdBy_and_usedBy_and_expiresAt", (q) =>
        q
          .eq("createdBy", ctx.user._id)
          .eq("usedBy", undefined)
          .gt("expiresAt", now),
      )
      .take(MAX_PENDING);
    if (pending.length >= MAX_PENDING) {
      // Drop the oldest pending link rather than failing.
      await ctx.db.delete("signupInvitations", pending[0]._id);
    }
    const token = generateToken();
    const expiresAt = now + SIGNUP_INVITATION_TTL_MS;
    await ctx.db.insert("signupInvitations", {
      token,
      name,
      createdBy: ctx.user._id,
      expiresAt,
    });
    return { token, expiresAt };
  },
});

const signupLinkValidator = v.object({
  _id: v.id("signupInvitations"),
  _creationTime: v.number(),
  name: v.optional(v.string()),
  status: v.union(
    v.literal("pending"),
    v.literal("used"),
    v.literal("expired"),
  ),
  expiresAt: v.number(),
  // Only for pending links, so they can be copied again.
  token: v.optional(v.string()),
  usedAt: v.optional(v.number()),
  usedByName: v.optional(v.string()),
});

/**
 * All the admin's sign-up links, newest first, used and expired ones
 * included. `now` comes from the client because queries must not read the
 * clock.
 */
export const list = authedQuery({
  args: { now: v.number(), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(signupLinkValidator),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    const result = await ctx.db
      .query("signupInvitations")
      .withIndex("by_createdBy", (q) => q.eq("createdBy", ctx.user._id))
      .order("desc")
      .paginate(args.paginationOpts);
    const page = await Promise.all(
      result.page.map(async (invitation) => {
        const base = {
          _id: invitation._id,
          _creationTime: invitation._creationTime,
          name: invitation.name,
          expiresAt: invitation.expiresAt,
        };
        if (invitation.usedBy) {
          const user = await ctx.db.get("users", invitation.usedBy);
          return {
            ...base,
            status: "used" as const,
            usedAt: invitation.usedAt,
            usedByName: user?.name,
          };
        }
        if (invitation.expiresAt <= args.now) {
          return { ...base, status: "expired" as const };
        }
        return { ...base, status: "pending" as const, token: invitation.token };
      }),
    );
    return { ...result, page };
  },
});

/**
 * Deletes a link: revokes it while pending, or cleans up the history once
 * it is used or expired.
 */
export const remove = authedMutation({
  args: { invitationId: v.id("signupInvitations") },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    const invitation = await ctx.db.get("signupInvitations", args.invitationId);
    if (!invitation || invitation.createdBy !== ctx.user._id) {
      throw appError("SIGNUP_LINK_NOT_FOUND", "Invitation not found.");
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
    const now = Date.now();
    const invitation = await getUsableSignupInvitation(ctx, args.token, now);
    const user = await getProfileByAuthId(ctx, args.authId);
    if (invitation && user) {
      await ctx.db.patch("signupInvitations", invitation._id, {
        usedBy: user._id,
        usedAt: now,
      });
    }
    return null;
  },
});
