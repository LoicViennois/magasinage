import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { appError } from "./errors";

const MAX_CHANGE_ID_LENGTH = 64;

/**
 * Argument of the mutations a device can keep and send later (OFF-002): an id
 * it gives to the change, the same each time it sends it again.
 */
export const changeIdArg = { changeId: v.optional(v.string()) };

/**
 * Runs `apply` unless this person's change was applied already, in which case
 * its first result is returned. A device that lost the network while sending
 * cannot know whether its change arrived, so it sends it again. The record is
 * written in the same transaction as the change: both exist, or neither.
 */
export async function applyOnce<T extends string | null>(
  ctx: MutationCtx & { user: Doc<"users"> },
  changeId: string | undefined,
  apply: () => Promise<T>,
): Promise<T> {
  if (changeId === undefined) {
    return await apply();
  }
  if (changeId.length === 0 || changeId.length > MAX_CHANGE_ID_LENGTH) {
    throw appError("CHANGE_ID_INVALID", "Invalid change id.");
  }
  const applied = await ctx.db
    .query("appliedChanges")
    .withIndex("by_userId_and_changeId", (q) =>
      q.eq("userId", ctx.user._id).eq("changeId", changeId),
    )
    .unique();
  if (applied) {
    return applied.result as T;
  }
  const result = await apply();
  await ctx.db.insert("appliedChanges", {
    userId: ctx.user._id,
    changeId,
    result,
  });
  return result;
}
