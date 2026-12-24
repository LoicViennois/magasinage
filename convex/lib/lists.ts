import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { MAX_LISTS_PER_GROUP } from "./access";

/** The group's secondary lists, oldest first. */
export async function secondaryLists(ctx: QueryCtx, groupId: Id<"groups">) {
  return await ctx.db
    .query("lists")
    .withIndex("by_groupId", (q) => q.eq("groupId", groupId))
    .take(MAX_LISTS_PER_GROUP);
}
