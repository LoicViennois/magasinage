import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { requireMember } from "./lib/access";
import { appError } from "./lib/errors";
import { authedMutation, authedQuery } from "./lib/functions";
import { normalizeItemName } from "./lib/itemText";
import { enforceRateLimit } from "./lib/rateLimit";
import { cleanText } from "./lib/validation";
import { clearLastCheckedStoreIfMatches } from "./expenses";

const MAX_STORES_PER_GROUP = 50;
const MAX_ITEMS_SCAN = 1000;

const storeValidator = v.object({
  _id: v.id("stores"),
  _creationTime: v.number(),
  groupId: v.id("groups"),
  name: v.string(),
  order: v.number(),
  createdBy: v.id("users"),
});

async function getStoreForMember(
  ctx: MutationCtx,
  storeId: Id<"stores">,
  user: Doc<"users">,
) {
  const store = await ctx.db.get("stores", storeId);
  if (!store) {
    throw appError("NOT_FOUND", "Store not found.");
  }
  await requireMember(ctx, store.groupId, user);
  return store;
}

export const list = authedQuery({
  args: { groupId: v.id("groups") },
  returns: v.array(storeValidator),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    return await ctx.db
      .query("stores")
      .withIndex("by_groupId_and_order", (q) => q.eq("groupId", args.groupId))
      .take(MAX_STORES_PER_GROUP);
  },
});

export const create = authedMutation({
  args: { groupId: v.id("groups"), name: v.string() },
  returns: v.id("stores"),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const name = cleanText(args.name, "Store", { max: 80 });
    const normalizedName = normalizeItemName(name);
    const existing = await ctx.db
      .query("stores")
      .withIndex("by_groupId_and_order", (q) => q.eq("groupId", args.groupId))
      .take(MAX_STORES_PER_GROUP);
    if (existing.length >= MAX_STORES_PER_GROUP) {
      throw appError("CONFLICT", "This list has reached the store limit.");
    }
    if (existing.some((s) => normalizeItemName(s.name) === normalizedName)) {
      throw appError("CONFLICT", "A store with this name already exists.");
    }
    const maxOrder = existing.reduce((max, s) => Math.max(max, s.order), -1);
    const storeId = await ctx.db.insert("stores", {
      groupId: args.groupId,
      name,
      order: Math.floor(maxOrder) + 1,
      createdBy: ctx.user._id,
    });
    return storeId;
  },
});

export const rename = authedMutation({
  args: { storeId: v.id("stores"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const store = await getStoreForMember(ctx, args.storeId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const name = cleanText(args.name, "Store", { max: 80 });
    const normalizedName = normalizeItemName(name);
    const existing = await ctx.db
      .query("stores")
      .withIndex("by_groupId_and_order", (q) => q.eq("groupId", store.groupId))
      .take(MAX_STORES_PER_GROUP);
    if (
      existing.some(
        (s) =>
          s._id !== store._id && normalizeItemName(s.name) === normalizedName,
      )
    ) {
      throw appError("CONFLICT", "A store with this name already exists.");
    }
    await ctx.db.patch("stores", args.storeId, { name });
    return null;
  },
});

export const reorder = authedMutation({
  args: { groupId: v.id("groups"), storeIds: v.array(v.id("stores")) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const existing = await ctx.db
      .query("stores")
      .withIndex("by_groupId_and_order", (q) => q.eq("groupId", args.groupId))
      .take(MAX_STORES_PER_GROUP);
    const byId = new Map(existing.map((s) => [s._id, s]));
    const seen = new Set<Id<"stores">>();
    let order = 0;
    for (const id of args.storeIds) {
      const store = byId.get(id);
      if (!store) {
        throw appError("NOT_FOUND", "Store not found.");
      }
      if (seen.has(id)) {
        continue;
      }
      seen.add(id);
      if (store.order !== order) {
        await ctx.db.patch("stores", id, { order });
      }
      order++;
    }
    for (const store of existing) {
      if (!seen.has(store._id)) {
        if (store.order !== order) {
          await ctx.db.patch("stores", store._id, { order });
        }
        order++;
      }
    }
    return null;
  },
});

export const remove = authedMutation({
  args: { storeId: v.id("stores") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const store = await getStoreForMember(ctx, args.storeId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);

    // Move all items in this store back to unstored.
    for (const completed of [false, true]) {
      const items = await ctx.db
        .query("items")
        .withIndex("by_groupId_and_completed_and_order", (q) =>
          q.eq("groupId", store.groupId).eq("completed", completed),
        )
        .take(MAX_ITEMS_SCAN);
      for (const item of items) {
        if (item.storeId === store._id) {
          await ctx.db.patch("items", item._id, { storeId: undefined });
        }
      }
    }

    // Clear remembered store references for this store.
    const orders = await ctx.db
      .query("itemOrders")
      .withIndex("by_groupId_and_normalizedText", (q) =>
        q.eq("groupId", store.groupId),
      )
      .take(MAX_ITEMS_SCAN);
    for (const row of orders) {
      if (row.storeId === store._id) {
        await ctx.db.patch("itemOrders", row._id, { storeId: undefined });
      }
    }

    await clearLastCheckedStoreIfMatches(ctx, store.groupId, store._id);
    await ctx.db.delete("stores", store._id);
    return null;
  },
});
