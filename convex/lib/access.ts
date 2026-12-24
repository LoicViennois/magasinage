import { v } from "convex/values";
import type { Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { appError } from "./errors";

export const MAX_GROUPS_PER_USER = 100;
export const MAX_MEMBERS_PER_GROUP = 100;
/** Secondary lists; the main one is not counted. */
export const MAX_LISTS_PER_GROUP = 10;

export const roleValidator = v.union(v.literal("owner"), v.literal("member"));
export type Role = Infer<typeof roleValidator>;

export async function getMembership(
  ctx: QueryCtx,
  groupId: Id<"groups">,
  userId: Id<"users">,
) {
  return await ctx.db
    .query("memberships")
    .withIndex("by_groupId_and_userId", (q) =>
      q.eq("groupId", groupId).eq("userId", userId),
    )
    .unique();
}

/**
 * Throws NOT_FOUND unless the user belongs to the group. Non-members get
 * NOT_FOUND rather than FORBIDDEN so group ids cannot be probed.
 */
export async function requireMember(
  ctx: QueryCtx,
  groupId: Id<"groups">,
  user: Doc<"users">,
) {
  const membership = await getMembership(ctx, groupId, user._id);
  if (!membership) {
    throw appError("GROUP_NOT_FOUND", "Group not found.");
  }
  return membership;
}

/** The secondary list a function is about; left out for the main list. */
export const listIdArg = { listId: v.optional(v.id("lists")) };

/**
 * For changes: throws unless the user belongs to the group and the list is
 * one of its own. Queries only need `requireMember`, for a list of another
 * group, or just deleted, holds nothing for this one.
 */
export async function requireList(
  ctx: QueryCtx,
  groupId: Id<"groups">,
  listId: Id<"lists"> | undefined,
  user: Doc<"users">,
) {
  await requireMember(ctx, groupId, user);
  if (listId === undefined) {
    return;
  }
  const list = await ctx.db.get("lists", listId);
  if (!list || list.groupId !== groupId) {
    throw appError("LIST_NOT_FOUND", "List not found.");
  }
}

/**
 * Throws unless the user is an owner of the group.
 */
export async function requireOwner(
  ctx: QueryCtx,
  groupId: Id<"groups">,
  user: Doc<"users">,
) {
  const membership = await requireMember(ctx, groupId, user);
  if (membership.role !== "owner") {
    throw appError("OWNER_ONLY", "Only group owners can do this.");
  }
  return membership;
}

/**
 * Throws CONFLICT when joining one more group would exceed the limits that
 * bounded queries rely on.
 */
export async function assertCanJoin(
  ctx: QueryCtx,
  groupId: Id<"groups">,
  userId: Id<"users">,
) {
  const userGroups = await ctx.db
    .query("memberships")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .take(MAX_GROUPS_PER_USER);
  if (userGroups.length >= MAX_GROUPS_PER_USER) {
    throw appError(
      "TOO_MANY_GROUPS",
      "You have reached the maximum number of groups.",
    );
  }
  const groupMembers = await ctx.db
    .query("memberships")
    .withIndex("by_groupId_and_userId", (q) => q.eq("groupId", groupId))
    .take(MAX_MEMBERS_PER_GROUP);
  if (groupMembers.length >= MAX_MEMBERS_PER_GROUP) {
    throw appError("GROUP_FULL", "This group is full.");
  }
}
