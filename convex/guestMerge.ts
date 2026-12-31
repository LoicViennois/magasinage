import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { reassignedEntry } from "./lib/guestMerge";

const EXPENSE_BATCH_SIZE = 200;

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
