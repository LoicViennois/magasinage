import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * How long applied changes are remembered. A device only sends one again when
 * the network dropped before the answer, at its next connection: well within
 * this time.
 */
export const APPLIED_CHANGE_RETENTION_MS = 90 * DAY_MS;
const PURGE_BATCH_SIZE = 500;

/** Forgets old applied changes, one batch per run (see crons.ts). */
export const purge = internalMutation({
  args: { now: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const before = (args.now ?? Date.now()) - APPLIED_CHANGE_RETENTION_MS;
    const old = await ctx.db
      .query("appliedChanges")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", before))
      .take(PURGE_BATCH_SIZE);
    for (const change of old) {
      await ctx.db.delete("appliedChanges", change._id);
    }
    if (old.length === PURGE_BATCH_SIZE) {
      await ctx.scheduler.runAfter(0, internal.appliedChanges.purge, {
        now: args.now,
      });
    }
    return null;
  },
});
