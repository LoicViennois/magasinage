import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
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
  order: v.optional(v.number()),
});

/** The group's items to do, in list order. */
async function activeItems(ctx: QueryCtx, groupId: Id<"groups">) {
  return await ctx.db
    .query("items")
    .withIndex("by_groupId_and_completed_and_order", (q) =>
      q.eq("groupId", groupId).eq("completed", false),
    )
    .take(MAX_ACTIVE_ITEMS);
}

/** The place after every item, done ones included, so an item added goes last. */
async function nextOrder(ctx: QueryCtx, groupId: Id<"groups">) {
  let max = -1;
  for (const completed of [false, true]) {
    const last = await ctx.db
      .query("items")
      .withIndex("by_groupId_and_completed_and_order", (q) =>
        q.eq("groupId", groupId).eq("completed", completed),
      )
      .order("desc")
      .first();
    if (last?.order !== undefined) {
      max = Math.max(max, last.order);
    }
  }
  return Math.floor(max) + 1;
}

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
    const active = await activeItems(ctx, args.groupId);
    const completed = await ctx.db
      .query("items")
      .withIndex("by_groupId_and_completed_and_order", (q) =>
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
    const active = await activeItems(ctx, args.groupId);
    if (active.length >= MAX_ACTIVE_ITEMS) {
      throw appError("CONFLICT", "This list is full.");
    }
    return await ctx.db.insert("items", {
      groupId: args.groupId,
      text,
      completed: false,
      createdBy: ctx.user._id,
      order: await nextOrder(ctx, args.groupId),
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

/**
 * Moves an item to do just before another one, or to the end of the list
 * when `beforeItemId` is null. Naming the neighbor rather than an index
 * keeps the move right when someone else changes the list meanwhile.
 */
export const move = authedMutation({
  args: {
    itemId: v.id("items"),
    beforeItemId: v.union(v.id("items"), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const item = await getItemForMember(ctx, args.itemId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    if (item.completed) {
      throw appError("CONFLICT", "A done item does not move.");
    }
    if (args.beforeItemId === args.itemId) {
      return null;
    }
    if (args.beforeItemId !== null) {
      const before = await ctx.db.get("items", args.beforeItemId);
      if (!before || before.groupId !== item.groupId) {
        throw appError("NOT_FOUND", "Item not found.");
      }
      if (before.completed) {
        throw appError("CONFLICT", "A done item does not move.");
      }
    }

    const others = (await activeItems(ctx, item.groupId)).filter(
      (i) => i._id !== item._id,
    );
    const index =
      args.beforeItemId === null
        ? others.length
        : others.findIndex((i) => i._id === args.beforeItemId);
    const previous = others[index - 1] as Doc<"items"> | undefined;
    const next = others[index] as Doc<"items"> | undefined;

    // Usually one write: the item takes a place between its new neighbors.
    const low = previous ? previous.order : -1;
    const high = next ? next.order : (low ?? 0) + 2;
    if (low !== undefined && high !== undefined) {
      const order = (low + high) / 2;
      if (order > low && order < high) {
        await ctx.db.patch("items", item._id, { order });
        return null;
      }
    }

    // No room left between them, or items without a place: number them all.
    const ordered = [...others.slice(0, index), item, ...others.slice(index)];
    for (const [order, i] of ordered.entries()) {
      if (i.order !== order) {
        await ctx.db.patch("items", i._id, { order });
      }
    }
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
      .withIndex("by_groupId_and_completed_and_order", (q) =>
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
