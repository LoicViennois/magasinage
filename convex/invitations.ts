import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { assertCanJoin, getMembership, requireMember } from "./lib/access";
import { appError } from "./lib/errors";
import {
  authedMutation,
  authedQuery,
  getUser,
  requireAccount,
} from "./lib/functions";
import { insertMembership } from "./lib/memberColors";
import { enforceRateLimit } from "./lib/rateLimit";
import { generateToken } from "./lib/tokens";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_INVITATIONS_PER_GROUP = 20;

/**
 * Gives the group's invite link to share. Any member with an account can
 * invite. A group has one running link: while it has neither expired nor
 * been revoked, it is returned instead of a new one (INV-007).
 */
export const create = authedMutation({
  args: { groupId: v.id("groups") },
  returns: v.object({ token: v.string(), expiresAt: v.number() }),
  handler: async (ctx, args) => {
    requireAccount(ctx.user);
    await requireMember(ctx, args.groupId, ctx.user);
    await enforceRateLimit(ctx, "createInvitation", ctx.user._id);
    const existing = await ctx.db
      .query("invitations")
      .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
      .take(MAX_INVITATIONS_PER_GROUP);
    const now = Date.now();
    const running = existing.filter((invitation) => invitation.expiresAt > now);
    if (running.length > 0) {
      // Oldest first: the newest running link, if older data left several.
      const { token, expiresAt } = running[running.length - 1];
      return { token, expiresAt };
    }
    if (existing.length >= MAX_INVITATIONS_PER_GROUP) {
      // Drop the oldest link rather than failing.
      await ctx.db.delete("invitations", existing[0]._id);
    }
    const token = generateToken();
    const expiresAt = now + INVITATION_TTL_MS;
    await ctx.db.insert("invitations", {
      groupId: args.groupId,
      token,
      createdBy: ctx.user._id,
      expiresAt,
    });
    return { token, expiresAt };
  },
});

/**
 * Active invite links of a group, newest first.
 */
export const listForGroup = authedQuery({
  args: { groupId: v.id("groups"), now: v.number() },
  returns: v.array(
    v.object({
      _id: v.id("invitations"),
      token: v.string(),
      expiresAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    const invitations = await ctx.db
      .query("invitations")
      .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
      .order("desc")
      .take(MAX_INVITATIONS_PER_GROUP);
    return invitations
      .filter((invitation) => invitation.expiresAt > args.now)
      .map(({ _id, token, expiresAt }) => ({ _id, token, expiresAt }));
  },
});

export const revoke = authedMutation({
  args: { invitationId: v.id("invitations") },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAccount(ctx.user);
    const invitation = await ctx.db.get("invitations", args.invitationId);
    if (!invitation) {
      throw appError("INVITE_LINK_NOT_FOUND", "Invitation not found.");
    }
    await requireMember(ctx, invitation.groupId, ctx.user);
    await ctx.db.delete("invitations", invitation._id);
    return null;
  },
});

/**
 * What the invite page shows before accepting. Knowing the token is the
 * credential, so only the group name is revealed. `now` is passed by the
 * client because queries must not read the clock.
 */
export const preview = query({
  args: { token: v.string(), now: v.number() },
  returns: v.union(
    v.object({
      status: v.literal("valid"),
      groupId: v.id("groups"),
      groupName: v.string(),
      alreadyMember: v.boolean(),
    }),
    v.object({ status: v.literal("invalid") }),
  ),
  handler: async (ctx, args) => {
    const invitation = await ctx.db
      .query("invitations")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (!invitation || invitation.expiresAt <= args.now) {
      return { status: "invalid" as const };
    }
    const group = await ctx.db.get("groups", invitation.groupId);
    if (!group) {
      return { status: "invalid" as const };
    }
    const user = await getUser(ctx);
    const alreadyMember = user
      ? (await getMembership(ctx, group._id, user._id)) !== null
      : false;
    return {
      status: "valid" as const,
      groupId: group._id,
      groupName: group.name,
      alreadyMember,
    };
  },
});

export const accept = authedMutation({
  args: { token: v.string() },
  returns: v.id("groups"),
  handler: async (ctx, args): Promise<Id<"groups">> => {
    await enforceRateLimit(ctx, "acceptInvitation", ctx.user._id);
    const invitation = await ctx.db
      .query("invitations")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (!invitation || invitation.expiresAt <= Date.now()) {
      throw appError(
        "INVITE_LINK_INVALID",
        "This invite link is invalid or expired.",
      );
    }
    const group = await ctx.db.get("groups", invitation.groupId);
    if (!group) {
      throw appError(
        "INVITE_LINK_INVALID",
        "This invite link is invalid or expired.",
      );
    }
    const existing = await getMembership(ctx, group._id, ctx.user._id);
    if (!existing) {
      await assertCanJoin(ctx, group._id, ctx.user._id);
      await insertMembership(ctx, {
        groupId: group._id,
        userId: ctx.user._id,
        role: "member",
      });
    }
    return group._id;
  },
});
