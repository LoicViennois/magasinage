/**
 * Hands what a guest has in a group over to the account they became: the
 * account is the same member as the guest was (ACC-003).
 */
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

const REMOVED_BATCH_SIZE = 500;

type UserId = Id<"users">;

/**
 * Renames `from` to `to` in the shares of an expense or of the default split.
 * When both have a share, the two add up.
 */
export function mergeShares<
  T extends { userId: UserId; percentage: number; amountMinor?: number },
>(shares: ReadonlyArray<T>, from: UserId, to: UserId): T[] {
  const result: T[] = [];
  for (const share of shares) {
    const renamed = share.userId === from ? { ...share, userId: to } : share;
    const index = result.findIndex((other) => other.userId === renamed.userId);
    if (index === -1) {
      result.push(renamed);
      continue;
    }
    const other = result[index];
    result[index] = {
      ...other,
      percentage:
        Math.round((other.percentage + renamed.percentage) * 100) / 100,
      ...(other.amountMinor !== undefined
        ? { amountMinor: other.amountMinor + (renamed.amountMinor ?? 0) }
        : {}),
    };
  }
  return result;
}

/** The new values of the fields of an expense that name `from`. */
export function reassignedEntry<
  T extends {
    paidBy: UserId;
    createdBy: UserId;
    splits: Array<{ userId: UserId; amountMinor: number; percentage: number }>;
  },
>(entry: T, from: UserId, to: UserId) {
  if (
    entry.paidBy !== from &&
    entry.createdBy !== from &&
    !entry.splits.some((s) => s.userId === from)
  ) {
    return null;
  }
  return {
    paidBy: entry.paidBy === from ? to : entry.paidBy,
    createdBy: entry.createdBy === from ? to : entry.createdBy,
    splits: mergeShares(entry.splits, from, to),
  };
}

/**
 * Moves the default split, the balance and the expenses of `from` to `to` in
 * one group. The default split and the balance move at once; the expenses,
 * which have no bound, follow in scheduled batches. Idempotent.
 */
export async function reassignExpenseData(
  ctx: MutationCtx,
  groupId: Id<"groups">,
  from: UserId,
  to: UserId,
) {
  const settings = await ctx.db
    .query("expenseSettings")
    .withIndex("by_groupId", (q) => q.eq("groupId", groupId))
    .unique();
  if (settings?.defaultShares.some((s) => s.userId === from)) {
    await ctx.db.patch("expenseSettings", settings._id, {
      defaultShares: mergeShares(settings.defaultShares, from, to),
    });
  }

  const balanceOf = (userId: UserId) =>
    ctx.db
      .query("expenseBalances")
      .withIndex("by_groupId_and_userId", (q) =>
        q.eq("groupId", groupId).eq("userId", userId),
      )
      .unique();
  const oldBalance = await balanceOf(from);
  if (oldBalance) {
    const newBalance = await balanceOf(to);
    if (newBalance) {
      await ctx.db.patch("expenseBalances", newBalance._id, {
        balanceMinor: newBalance.balanceMinor + oldBalance.balanceMinor,
      });
      await ctx.db.delete("expenseBalances", oldBalance._id);
    } else {
      await ctx.db.patch("expenseBalances", oldBalance._id, { userId: to });
    }
  }

  // Removals that can still be undone (EXP-011): a few minutes' worth.
  const removed = await ctx.db
    .query("removedExpenses")
    .withIndex("by_groupId", (q) => q.eq("groupId", groupId))
    .take(REMOVED_BATCH_SIZE);
  for (const entry of removed) {
    const changes = reassignedEntry(entry, from, to);
    if (changes) {
      await ctx.db.patch("removedExpenses", entry._id, changes);
    }
  }

  await ctx.scheduler.runAfter(0, internal.guestMerge.reassignExpenses, {
    groupId,
    from,
    to,
    cursor: null,
  });
}
