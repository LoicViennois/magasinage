import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import {
  getMembership,
  MAX_GROUPS_PER_USER,
  MAX_MEMBERS_PER_GROUP,
} from "./lib/access";
import { reassignedEntry, reassignExpenseData } from "./lib/guestMerge";

const EXPENSE_BATCH_SIZE = 200;
/** Bounds of the repair, far above what this app holds. */
const MAX_REPAIR_GROUPS = 200;
const MAX_REPAIR_USERS = 1000;
/** A guest joins their first group right after their session is created. */
const FIRST_JOIN_MS = 60 * 1000;

/**
 * Renames a guest to their account in the expenses of a group, one batch per
 * run. Balances are moved apart, by `reassignExpenseData`.
 */
export const reassignExpenses = internalMutation({
  args: {
    groupId: v.id("groups"),
    from: v.id("users"),
    to: v.id("users"),
    cursor: v.union(v.string(), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const result = await ctx.db
      .query("expenses")
      .withIndex("by_groupId_and_paidAt", (q) => q.eq("groupId", args.groupId))
      .paginate({ numItems: EXPENSE_BATCH_SIZE, cursor: args.cursor });
    for (const entry of result.page) {
      const changes = reassignedEntry(entry, args.from, args.to);
      if (changes) {
        await ctx.db.patch("expenses", entry._id, changes);
      }
    }
    if (!result.isDone) {
      await ctx.scheduler.runAfter(0, internal.guestMerge.reassignExpenses, {
        ...args,
        cursor: result.continueCursor,
      });
    }
    return null;
  },
});

/**
 * For each account that was a guest, the guest it was. The link is not stored:
 * it is read from the oldest membership moved to the account, which is older
 * than the account and was made just after the guest. A guest is kept only
 * when a single one and a single account fit.
 */
async function findUpgradedGuests(ctx: QueryCtx) {
  const guests = await ctx.db
    .query("users")
    .withIndex("by_kind", (q) => q.eq("kind", "guest"))
    .take(MAX_REPAIR_USERS);
  const emptied: Array<Doc<"users">> = [];
  for (const guest of guests) {
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_userId", (q) => q.eq("userId", guest._id))
      .first();
    if (!membership) {
      emptied.push(guest);
    }
  }

  const accountsByGuest = new Map<Id<"users">, Array<Id<"users">>>();
  for (const kind of ["admin", "user"] as const) {
    const accounts = await ctx.db
      .query("users")
      .withIndex("by_kind", (q) => q.eq("kind", kind))
      .take(MAX_REPAIR_USERS);
    for (const account of accounts) {
      const memberships = await ctx.db
        .query("memberships")
        .withIndex("by_userId", (q) => q.eq("userId", account._id))
        .take(MAX_GROUPS_PER_USER);
      const moved = memberships.filter(
        (m) => m._creationTime < account._creationTime,
      );
      if (moved.length === 0) {
        continue;
      }
      const joinedAt = Math.min(...moved.map((m) => m._creationTime));
      const candidates = emptied.filter(
        (g) =>
          g._creationTime <= joinedAt &&
          joinedAt - g._creationTime <= FIRST_JOIN_MS,
      );
      if (candidates.length === 1) {
        const guestId = candidates[0]._id;
        accountsByGuest.set(guestId, [
          ...(accountsByGuest.get(guestId) ?? []),
          account._id,
        ]);
      }
    }
  }

  return new Map(
    Array.from(accountsByGuest).flatMap(([guestId, accountIds]) =>
      accountIds.length === 1 ? [[guestId, accountIds[0]] as const] : [],
    ),
  );
}

const personValidator = v.object({ id: v.id("users"), name: v.string() });

/**
 * One-off repair of the groups where a guest got an account before their
 * expenses followed (ACC-003). Run it from the Convex dashboard:
 *
 * - `{}` lists what it would do and changes nothing;
 * - `{ "apply": true }` repairs every guest whose account was found;
 * - `pairs` names the account of a guest listed without one.
 */
export const repair = internalMutation({
  args: {
    apply: v.optional(v.boolean()),
    pairs: v.optional(
      v.array(
        v.object({
          groupId: v.id("groups"),
          guestId: v.id("users"),
          accountId: v.id("users"),
        }),
      ),
    ),
  },
  returns: v.array(
    v.object({
      groupId: v.id("groups"),
      group: v.string(),
      guest: personValidator,
      guestBalanceMinor: v.number(),
      account: v.union(personValidator, v.null()),
      // Whom a pair may name, when the account was not found.
      members: v.array(personValidator),
      repaired: v.boolean(),
    }),
  ),
  handler: async (ctx, args) => {
    const found = await findUpgradedGuests(ctx);
    const groups = await ctx.db.query("groups").take(MAX_REPAIR_GROUPS);
    const report = [];
    for (const group of groups) {
      const memberships = await ctx.db
        .query("memberships")
        .withIndex("by_groupId_and_userId", (q) => q.eq("groupId", group._id))
        .take(MAX_MEMBERS_PER_GROUP);
      const settings = await ctx.db
        .query("expenseSettings")
        .withIndex("by_groupId", (q) => q.eq("groupId", group._id))
        .unique();
      const balances = await ctx.db
        .query("expenseBalances")
        .withIndex("by_groupId_and_userId", (q) => q.eq("groupId", group._id))
        .take(MAX_REPAIR_USERS);
      const named = new Set([
        ...balances.map((b) => b.userId),
        ...(settings?.defaultShares.map((s) => s.userId) ?? []),
      ]);
      const members: Array<{ id: Id<"users">; name: string }> = [];
      for (const membership of memberships) {
        const user = await ctx.db.get("users", membership.userId);
        if (user && user.kind !== "guest") {
          members.push({ id: user._id, name: user.name });
        }
      }

      for (const userId of named) {
        const guest = await ctx.db.get("users", userId);
        if (
          guest?.kind !== "guest" ||
          (await getMembership(ctx, group._id, userId))
        ) {
          continue;
        }
        const pair = args.pairs?.find(
          (p) => p.groupId === group._id && p.guestId === userId,
        );
        const accountId = pair?.accountId ?? found.get(userId);
        // The account must be a member of this very group.
        const account = members.find((m) => m.id === accountId) ?? null;
        const repaired = args.apply === true && account !== null;
        report.push({
          groupId: group._id,
          group: group.name,
          guest: { id: guest._id, name: guest.name },
          guestBalanceMinor:
            balances.find((b) => b.userId === userId)?.balanceMinor ?? 0,
          account,
          members: account ? [] : members,
          repaired,
        });
        if (repaired) {
          await reassignExpenseData(ctx, group._id, userId, account.id);
        }
      }
    }
    return report;
  },
});
