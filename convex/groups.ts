import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { internalMutation } from "./_generated/server";
import {
  MAX_GROUPS_PER_USER,
  MAX_MEMBERS_PER_GROUP,
  requireMember,
  requireOwner,
  roleValidator,
} from "./lib/access";
import { appError } from "./lib/errors";
import { authedMutation, authedQuery, requireAccount } from "./lib/functions";
import { fillMemberColors, insertMembership } from "./lib/memberColors";
import { userKindValidator } from "./lib/profiles";
import { enforceRateLimit } from "./lib/rateLimit";
import { cleanText } from "./lib/validation";

const CLEANUP_BATCH_SIZE = 200;

const groupSummaryValidator = v.object({
  _id: v.id("groups"),
  name: v.string(),
  role: roleValidator,
});

const memberValidator = v.object({
  userId: v.id("users"),
  name: v.string(),
  image: v.optional(v.string()),
  kind: userKindValidator,
  role: roleValidator,
  // Palette index, absent until the group's colors are completed.
  color: v.optional(v.number()),
});

/**
 * Groups the signed-in user belongs to.
 */
export const list = authedQuery({
  args: {},
  returns: v.array(groupSummaryValidator),
  handler: async (ctx) => {
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_userId", (q) => q.eq("userId", ctx.user._id))
      .take(MAX_GROUPS_PER_USER);
    const groups = await Promise.all(
      memberships.map(async (membership) => {
        const group = await ctx.db.get("groups", membership.groupId);
        return group
          ? { _id: group._id, name: group.name, role: membership.role }
          : null;
      }),
    );
    return groups
      .filter((group) => group !== null)
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

/**
 * A group with its members. Throws NOT_FOUND for non-members.
 * Never returns the members' emails (GRP-009).
 */
export const get = authedQuery({
  args: { groupId: v.id("groups") },
  returns: v.object({
    _id: v.id("groups"),
    name: v.string(),
    myRole: roleValidator,
    members: v.array(memberValidator),
  }),
  handler: async (ctx, args) => {
    const membership = await requireMember(ctx, args.groupId, ctx.user);
    const group = await ctx.db.get("groups", args.groupId);
    if (!group) {
      throw appError("GROUP_NOT_FOUND", "Group not found.");
    }
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_groupId_and_userId", (q) => q.eq("groupId", group._id))
      .take(MAX_MEMBERS_PER_GROUP);
    const members = await Promise.all(
      memberships.map(async (m) => {
        const user = await ctx.db.get("users", m.userId);
        return user
          ? {
              userId: user._id,
              name: user.name,
              image: user.image,
              kind: user.kind,
              role: m.role,
              color: m.color,
            }
          : null;
      }),
    );
    return {
      _id: group._id,
      name: group.name,
      myRole: membership.role,
      members: members.filter((member) => member !== null),
    };
  },
});

export const create = authedMutation({
  args: { name: v.string() },
  returns: v.id("groups"),
  handler: async (ctx, args) => {
    requireAccount(ctx.user);
    await enforceRateLimit(ctx, "createGroup", ctx.user._id);
    const name = cleanText(args.name, "Group name", { max: 80 });
    const myGroups = await ctx.db
      .query("memberships")
      .withIndex("by_userId", (q) => q.eq("userId", ctx.user._id))
      .take(MAX_GROUPS_PER_USER);
    if (myGroups.length >= MAX_GROUPS_PER_USER) {
      throw appError(
        "TOO_MANY_GROUPS",
        "You have reached the maximum number of groups.",
      );
    }
    const groupId = await ctx.db.insert("groups", {
      name,
      createdBy: ctx.user._id,
    });
    await insertMembership(ctx, {
      groupId,
      userId: ctx.user._id,
      role: "owner",
    });
    return groupId;
  },
});

/**
 * Gives a color to the members of a group who have none (they joined before
 * colors existed). Does nothing once everyone has one.
 *
 * @noscreen the app calls it by itself when an older group opens
 */
export const ensureMemberColors = authedMutation({
  args: { groupId: v.id("groups") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    await fillMemberColors(ctx, args.groupId);
    return null;
  },
});

export const rename = authedMutation({
  args: { groupId: v.id("groups"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.groupId, ctx.user);
    const name = cleanText(args.name, "Group name", { max: 80 });
    await ctx.db.patch("groups", args.groupId, { name });
    return null;
  },
});

/**
 * Leaves a group. The last owner must delete the group instead, so a group
 * is never left without anyone able to manage it.
 */
export const leave = authedMutation({
  args: { groupId: v.id("groups") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const membership = await requireMember(ctx, args.groupId, ctx.user);
    if (membership.role === "owner") {
      const owners = (
        await ctx.db
          .query("memberships")
          .withIndex("by_groupId_and_userId", (q) =>
            q.eq("groupId", args.groupId),
          )
          .take(MAX_MEMBERS_PER_GROUP)
      ).filter((m) => m.role === "owner");
      if (owners.length <= 1) {
        throw appError(
          "LAST_OWNER",
          "You are the only owner. Promote someone or delete the group.",
        );
      }
    }
    await ctx.db.delete("memberships", membership._id);
    return null;
  },
});

export const removeMember = authedMutation({
  args: { groupId: v.id("groups"), userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.groupId, ctx.user);
    if (args.userId === ctx.user._id) {
      throw appError("OWN_MEMBERSHIP", "Use “Leave group” instead.");
    }
    const target = await ctx.db
      .query("memberships")
      .withIndex("by_groupId_and_userId", (q) =>
        q.eq("groupId", args.groupId).eq("userId", args.userId),
      )
      .unique();
    if (!target) {
      throw appError("MEMBER_NOT_FOUND", "Member not found.");
    }
    await ctx.db.delete("memberships", target._id);
    return null;
  },
});

export const setRole = authedMutation({
  args: { groupId: v.id("groups"), userId: v.id("users"), role: roleValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.groupId, ctx.user);
    if (args.userId === ctx.user._id) {
      throw appError("OWN_ROLE", "You cannot change your own role.");
    }
    const target = await ctx.db
      .query("memberships")
      .withIndex("by_groupId_and_userId", (q) =>
        q.eq("groupId", args.groupId).eq("userId", args.userId),
      )
      .unique();
    if (!target) {
      throw appError("MEMBER_NOT_FOUND", "Member not found.");
    }
    if (args.role === "owner") {
      // Owners manage the group, so they need a real account.
      const targetUser = await ctx.db.get("users", args.userId);
      if (!targetUser || targetUser.kind === "guest") {
        throw appError("GUEST_AS_OWNER", "Guests cannot become owners.");
      }
    }
    await ctx.db.patch("memberships", target._id, { role: args.role });
    return null;
  },
});

/**
 * Deletes the group immediately (access is gone at once) and removes its
 * data in background batches.
 */
export const remove = authedMutation({
  args: { groupId: v.id("groups") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.groupId, ctx.user);
    await ctx.db.delete("groups", args.groupId);
    await ctx.scheduler.runAfter(0, internal.groups.deleteGroupData, {
      groupId: args.groupId,
    });
    return null;
  },
});

/**
 * Takes a deleted account out of all its groups (ACC-016). A group left
 * without an owner gets its earliest member with an account as owner, or is
 * deleted when only guests, or nobody, remain.
 */
export async function leaveAllGroups(ctx: MutationCtx, userId: Id<"users">) {
  const memberships = await ctx.db
    .query("memberships")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .take(MAX_GROUPS_PER_USER);
  for (const membership of memberships) {
    await ctx.db.delete("memberships", membership._id);
    const remaining = await ctx.db
      .query("memberships")
      .withIndex("by_groupId_and_userId", (q) =>
        q.eq("groupId", membership.groupId),
      )
      .take(MAX_MEMBERS_PER_GROUP);
    if (remaining.some((m) => m.role === "owner")) {
      continue;
    }
    const byArrival = remaining.sort(
      (a, b) => a._creationTime - b._creationTime,
    );
    let successor: (typeof remaining)[number] | undefined;
    for (const candidate of byArrival) {
      const user = await ctx.db.get("users", candidate.userId);
      if (user && user.kind !== "guest") {
        successor = candidate;
        break;
      }
    }
    if (successor) {
      await ctx.db.patch("memberships", successor._id, { role: "owner" });
    } else {
      await ctx.db.delete("groups", membership.groupId);
      await ctx.scheduler.runAfter(0, internal.groups.deleteGroupData, {
        groupId: membership.groupId,
      });
    }
  }
}

/**
 * Removes everything that belongs to a deleted group, one batch per run.
 * When you add a table scoped by groupId, delete its rows here too.
 */
export const deleteGroupData = internalMutation({
  args: { groupId: v.id("groups") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_groupId_and_userId", (q) => q.eq("groupId", args.groupId))
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of memberships) {
      await ctx.db.delete("memberships", doc._id);
    }
    const invitations = await ctx.db
      .query("invitations")
      .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of invitations) {
      await ctx.db.delete("invitations", doc._id);
    }
    const lists = await ctx.db
      .query("lists")
      .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of lists) {
      await ctx.db.delete("lists", doc._id);
    }
    const stores = await ctx.db
      .query("stores")
      .withIndex("by_groupId_and_listId_and_order", (q) =>
        q.eq("groupId", args.groupId),
      )
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of stores) {
      await ctx.db.delete("stores", doc._id);
    }
    const items = await ctx.db
      .query("items")
      .withIndex("by_groupId_and_listId_and_completed_and_order", (q) =>
        q.eq("groupId", args.groupId),
      )
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of items) {
      await ctx.db.delete("items", doc._id);
    }
    const itemOrders = await ctx.db
      .query("itemOrders")
      .withIndex("by_groupId_and_listId_and_normalizedText", (q) =>
        q.eq("groupId", args.groupId),
      )
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of itemOrders) {
      await ctx.db.delete("itemOrders", doc._id);
    }
    const itemStats = await ctx.db
      .query("itemStats")
      .withIndex("by_groupId_and_normalizedText", (q) =>
        q.eq("groupId", args.groupId),
      )
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of itemStats) {
      await ctx.db.delete("itemStats", doc._id);
    }
    const groupEmojis = await ctx.db
      .query("groupEmojis")
      .withIndex("by_groupId_and_normalizedText", (q) =>
        q.eq("groupId", args.groupId),
      )
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of groupEmojis) {
      await ctx.db.delete("groupEmojis", doc._id);
    }
    const itemCooccurrences = await ctx.db
      .query("itemCooccurrences")
      .withIndex("by_groupId_and_itemA_and_itemB", (q) =>
        q.eq("groupId", args.groupId),
      )
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of itemCooccurrences) {
      await ctx.db.delete("itemCooccurrences", doc._id);
    }
    const expenseSettings = await ctx.db
      .query("expenseSettings")
      .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of expenseSettings) {
      await ctx.db.delete("expenseSettings", doc._id);
    }
    const expenses = await ctx.db
      .query("expenses")
      .withIndex("by_groupId_and_paidAt", (q) => q.eq("groupId", args.groupId))
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of expenses) {
      await ctx.db.delete("expenses", doc._id);
    }
    const removedExpenses = await ctx.db
      .query("removedExpenses")
      .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of removedExpenses) {
      await ctx.db.delete("removedExpenses", doc._id);
    }
    const removedStores = await ctx.db
      .query("removedStores")
      .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of removedStores) {
      await ctx.db.delete("removedStores", doc._id);
    }
    const expenseLabelStats = await ctx.db
      .query("expenseLabelStats")
      .withIndex("by_groupId_and_normalizedLabel", (q) =>
        q.eq("groupId", args.groupId),
      )
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of expenseLabelStats) {
      await ctx.db.delete("expenseLabelStats", doc._id);
    }
    const expenseTotals = await ctx.db
      .query("expenseTotals")
      .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of expenseTotals) {
      await ctx.db.delete("expenseTotals", doc._id);
    }
    const expenseBalances = await ctx.db
      .query("expenseBalances")
      .withIndex("by_groupId_and_userId", (q) => q.eq("groupId", args.groupId))
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of expenseBalances) {
      await ctx.db.delete("expenseBalances", doc._id);
    }
    if (
      memberships.length === CLEANUP_BATCH_SIZE ||
      invitations.length === CLEANUP_BATCH_SIZE ||
      lists.length === CLEANUP_BATCH_SIZE ||
      stores.length === CLEANUP_BATCH_SIZE ||
      items.length === CLEANUP_BATCH_SIZE ||
      itemOrders.length === CLEANUP_BATCH_SIZE ||
      itemStats.length === CLEANUP_BATCH_SIZE ||
      groupEmojis.length === CLEANUP_BATCH_SIZE ||
      itemCooccurrences.length === CLEANUP_BATCH_SIZE ||
      expenseSettings.length === CLEANUP_BATCH_SIZE ||
      expenses.length === CLEANUP_BATCH_SIZE ||
      removedExpenses.length === CLEANUP_BATCH_SIZE ||
      removedStores.length === CLEANUP_BATCH_SIZE ||
      expenseLabelStats.length === CLEANUP_BATCH_SIZE ||
      expenseTotals.length === CLEANUP_BATCH_SIZE ||
      expenseBalances.length === CLEANUP_BATCH_SIZE
    ) {
      await ctx.scheduler.runAfter(0, internal.groups.deleteGroupData, args);
    }
    return null;
  },
});
