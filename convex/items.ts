import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { requireMember } from "./lib/access";
import { appError } from "./lib/errors";
import { authedMutation, authedQuery } from "./lib/functions";
import { enforceRateLimit } from "./lib/rateLimit";
import { cleanText } from "./lib/validation";

// Bounds per group, so every read stays small.
const MAX_ACTIVE_ITEMS = 500;
const MAX_COMPLETED_SHOWN = 100;

const itemValidator = v.object({
  _id: v.id("items"),
  _creationTime: v.number(),
  groupId: v.id("groups"),
  text: v.string(),
  completed: v.boolean(),
  createdBy: v.id("users"),
});

/**
 * Loads an item and checks the caller belongs to its group. Every item
 * mutation goes through this, so authorization lives in one place.
 */
async function getItemForMember(
  ctx: MutationCtx,
  itemId: Id<"items">,
  user: Doc<"users">,
) {
  const item = await ctx.db.get("items", itemId);
  if (!item) {
    throw appError("NOT_FOUND", "Item not found.");
  }
  await requireMember(ctx, item.groupId, user);
  return item;
}

export const list = authedQuery({
  args: { groupId: v.id("groups") },
  returns: v.object({
    active: v.array(itemValidator),
    completed: v.array(itemValidator),
  }),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    const active = await ctx.db
      .query("items")
      .withIndex("by_groupId_and_completed", (q) =>
        q.eq("groupId", args.groupId).eq("completed", false),
      )
      .take(MAX_ACTIVE_ITEMS);
    const completed = await ctx.db
      .query("items")
      .withIndex("by_groupId_and_completed", (q) =>
        q.eq("groupId", args.groupId).eq("completed", true),
      )
      .order("desc")
      .take(MAX_COMPLETED_SHOWN);
    return { active, completed };
  },
});

export const add = authedMutation({
  args: { groupId: v.id("groups"), text: v.string() },
  returns: v.id("items"),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const text = cleanText(args.text, "Item", { max: 200 });
    const active = await ctx.db
      .query("items")
      .withIndex("by_groupId_and_completed", (q) =>
        q.eq("groupId", args.groupId).eq("completed", false),
      )
      .take(MAX_ACTIVE_ITEMS);
    if (active.length >= MAX_ACTIVE_ITEMS) {
      throw appError("CONFLICT", "This list is full.");
    }
    return await ctx.db.insert("items", {
      groupId: args.groupId,
      text,
      completed: false,
      createdBy: ctx.user._id,
    });
  },
});

export const setCompleted = authedMutation({
  args: { itemId: v.id("items"), completed: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await getItemForMember(ctx, args.itemId, ctx.user);
    await ctx.db.patch("items", args.itemId, { completed: args.completed });
    return null;
  },
});

export const remove = authedMutation({
  args: { itemId: v.id("items") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await getItemForMember(ctx, args.itemId, ctx.user);
    await ctx.db.delete("items", args.itemId);
    return null;
  },
});

/**
 * Deletes up to one batch of completed items and reports whether more
 * remain, so the client can call it again.
 */
export const clearCompleted = authedMutation({
  args: { groupId: v.id("groups") },
  returns: v.object({ hasMore: v.boolean() }),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    const batch = await ctx.db
      .query("items")
      .withIndex("by_groupId_and_completed", (q) =>
        q.eq("groupId", args.groupId).eq("completed", true),
      )
      .take(MAX_COMPLETED_SHOWN + 1);
    const toDelete = batch.slice(0, MAX_COMPLETED_SHOWN);
    for (const item of toDelete) {
      await ctx.db.delete("items", item._id);
    }
    return { hasMore: batch.length > MAX_COMPLETED_SHOWN };
  },
});
