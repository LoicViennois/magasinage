import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import {
  MAX_LISTS_PER_GROUP,
  listIdArg,
  requireList,
  requireMember,
} from "./lib/access";
import { applyOnce, changeIdArg } from "./lib/applyOnce";
import { appError } from "./lib/errors";
import { authedMutation, authedQuery } from "./lib/functions";
import { normalizeItemName } from "./lib/itemText";
import { enforceRateLimit } from "./lib/rateLimit";
import { guessStoreEmoji } from "./lib/placeEmoji";
import { cleanEmoji, cleanText } from "./lib/validation";

const MAX_STORES_PER_LIST = 50;
const MAX_ITEMS_SCAN = 1000;

const storeValidator = v.object({
  _id: v.id("stores"),
  _creationTime: v.number(),
  groupId: v.id("groups"),
  listId: v.optional(v.id("lists")),
  name: v.string(),
  order: v.number(),
  createdBy: v.id("users"),
  /** The chosen emoji, or the one guessed from the name. */
  emoji: v.string(),
  clientId: v.optional(v.string()),
});

async function getStoreForMember(
  ctx: MutationCtx,
  storeId: Id<"stores">,
  user: Doc<"users">,
) {
  const store = await ctx.db.get("stores", storeId);
  if (!store) {
    throw appError("STORE_NOT_FOUND", "Store not found.");
  }
  await requireMember(ctx, store.groupId, user);
  return store;
}

/** Every store of the group, whatever the list, main list first. */
export async function loadGroupStores(ctx: QueryCtx, groupId: Id<"groups">) {
  return await ctx.db
    .query("stores")
    .withIndex("by_groupId_and_listId_and_order", (q) =>
      q.eq("groupId", groupId),
    )
    .take(MAX_STORES_PER_LIST * (1 + MAX_LISTS_PER_GROUP));
}

export const list = authedQuery({
  args: { groupId: v.id("groups"), ...listIdArg },
  returns: v.array(storeValidator),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    const stores = await ctx.db
      .query("stores")
      .withIndex("by_groupId_and_listId_and_order", (q) =>
        q.eq("groupId", args.groupId).eq("listId", args.listId),
      )
      .take(MAX_STORES_PER_LIST);
    return stores.map((store) => ({
      ...store,
      emoji: store.emoji ?? guessStoreEmoji(store.name),
    }));
  },
});

/**
 * The stores of all the group's lists, main list first: an expense takes its
 * name and its emoji from any of them (LST-002).
 */
export const listAll = authedQuery({
  args: { groupId: v.id("groups") },
  returns: v.array(storeValidator),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    const stores = await loadGroupStores(ctx, args.groupId);
    return stores.map((store) => ({
      ...store,
      emoji: store.emoji ?? guessStoreEmoji(store.name),
    }));
  },
});

export const create = authedMutation({
  args: {
    ...changeIdArg,
    groupId: v.id("groups"),
    ...listIdArg,
    name: v.string(),
    emoji: v.optional(v.string()),
  },
  returns: v.id("stores"),
  handler: async (ctx, args) =>
    await applyOnce(ctx, args.changeId, async () => {
      await requireList(ctx, args.groupId, args.listId, ctx.user);
      await enforceRateLimit(ctx, "write", ctx.user._id);
      const name = cleanText(args.name, "Store", { max: 80 });
      const emoji =
        args.emoji === undefined
          ? guessStoreEmoji(name)
          : cleanEmoji(args.emoji);
      const normalizedName = normalizeItemName(name);
      const existing = await ctx.db
        .query("stores")
        .withIndex("by_groupId_and_listId_and_order", (q) =>
          q.eq("groupId", args.groupId).eq("listId", args.listId),
        )
        .take(MAX_STORES_PER_LIST);
      const sameName = existing.find(
        (store) => normalizeItemName(store.name) === normalizedName,
      );
      if (sameName && args.changeId !== undefined) {
        // Created by another member before this one arrived: use theirs
        // (OFF-003).
        return sameName._id;
      }
      if (existing.length >= MAX_STORES_PER_LIST) {
        throw appError(
          "TOO_MANY_STORES",
          "This list has reached the store limit.",
        );
      }
      if (sameName) {
        throw appError(
          "STORE_NAME_TAKEN",
          "A store with this name already exists.",
        );
      }
      const maxOrder = existing.reduce((max, s) => Math.max(max, s.order), -1);
      const storeId = await ctx.db.insert("stores", {
        groupId: args.groupId,
        listId: args.listId,
        name,
        emoji,
        order: Math.floor(maxOrder) + 1,
        createdBy: ctx.user._id,
        clientId: args.changeId,
      });
      return storeId;
    }),
});

export const setEmoji = authedMutation({
  args: { ...changeIdArg, storeId: v.id("stores"), emoji: v.string() },
  returns: v.null(),
  handler: async (ctx, args) =>
    await applyOnce(ctx, args.changeId, async () => {
      const store = await getStoreForMember(ctx, args.storeId, ctx.user);
      await enforceRateLimit(ctx, "write", ctx.user._id);
      const emoji = cleanEmoji(args.emoji);
      await ctx.db.patch("stores", store._id, { emoji });
      return null;
    }),
});

export const rename = authedMutation({
  args: {
    ...changeIdArg,
    storeId: v.id("stores"),
    name: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) =>
    await applyOnce(ctx, args.changeId, async () => {
      const store = await getStoreForMember(ctx, args.storeId, ctx.user);
      await enforceRateLimit(ctx, "write", ctx.user._id);
      const name = cleanText(args.name, "Store", { max: 80 });
      const normalizedName = normalizeItemName(name);
      const existing = await ctx.db
        .query("stores")
        .withIndex("by_groupId_and_listId_and_order", (q) =>
          q.eq("groupId", store.groupId).eq("listId", store.listId),
        )
        .take(MAX_STORES_PER_LIST);
      if (
        existing.some(
          (s) =>
            s._id !== store._id && normalizeItemName(s.name) === normalizedName,
        )
      ) {
        throw appError(
          "STORE_NAME_TAKEN",
          "A store with this name already exists.",
        );
      }
      // A store without an emoji shows the one guessed from its name: pin it so
      // that renaming keeps what the group saw.
      await ctx.db.patch("stores", args.storeId, {
        name,
        emoji: store.emoji ?? guessStoreEmoji(store.name),
      });
      return null;
    }),
});

export const reorder = authedMutation({
  args: {
    ...changeIdArg,
    groupId: v.id("groups"),
    ...listIdArg,
    storeIds: v.array(v.id("stores")),
  },
  returns: v.null(),
  handler: async (ctx, args) =>
    await applyOnce(ctx, args.changeId, async () => {
      await requireList(ctx, args.groupId, args.listId, ctx.user);
      await enforceRateLimit(ctx, "write", ctx.user._id);
      const existing = await ctx.db
        .query("stores")
        .withIndex("by_groupId_and_listId_and_order", (q) =>
          q.eq("groupId", args.groupId).eq("listId", args.listId),
        )
        .take(MAX_STORES_PER_LIST);
      const byId = new Map(existing.map((s) => [s._id, s]));
      const seen = new Set<Id<"stores">>();
      let order = 0;
      for (const id of args.storeIds) {
        const store = byId.get(id);
        if (!store) {
          if (args.changeId !== undefined) {
            // Removed before this order arrived (OFF-003).
            continue;
          }
          throw appError("STORE_NOT_FOUND", "Store not found.");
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
    }),
});

/** How long a deletion can be undone (MAG-001), in ms. */
const RESTORE_WINDOW_MS = 10 * 60 * 1000;

/**
 * Deletes a store; its items stay on the list, without a store. It is kept
 * aside for `RESTORE_WINDOW_MS` so that `restore` can put it back; the
 * returned id names it there.
 */
export const remove = authedMutation({
  args: { storeId: v.id("stores") },
  returns: v.id("removedStores"),
  handler: async (ctx, args) => {
    const store = await getStoreForMember(ctx, args.storeId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);

    // Move all items in this store back to unstored.
    const itemIds: Array<Id<"items">> = [];
    for (const completed of [false, true]) {
      const items = await ctx.db
        .query("items")
        .withIndex("by_groupId_and_listId_and_completed_and_order", (q) =>
          q
            .eq("groupId", store.groupId)
            .eq("listId", store.listId)
            .eq("completed", completed),
        )
        .take(MAX_ITEMS_SCAN);
      for (const item of items) {
        if (item.storeId === store._id) {
          await ctx.db.patch("items", item._id, { storeId: undefined });
          itemIds.push(item._id);
        }
      }
    }

    // Clear remembered store references for this store.
    const itemOrderIds: Array<Id<"itemOrders">> = [];
    const orders = await ctx.db
      .query("itemOrders")
      .withIndex("by_groupId_and_listId_and_normalizedText", (q) =>
        q.eq("groupId", store.groupId).eq("listId", store.listId),
      )
      .take(MAX_ITEMS_SCAN);
    for (const row of orders) {
      if (row.storeId === store._id) {
        await ctx.db.patch("itemOrders", row._id, { storeId: undefined });
        itemOrderIds.push(row._id);
      }
    }

    const { _id, _creationTime, ...fields } = store;
    const removedId = await ctx.db.insert("removedStores", {
      ...fields,
      itemIds,
      itemOrderIds,
    });
    await ctx.db.delete("stores", _id);
    await ctx.scheduler.runAfter(
      RESTORE_WINDOW_MS,
      internal.stores.purgeRemoved,
      { removedId },
    );
    return removedId;
  },
});

/**
 * Puts back a deleted store where it was, with the items that were not moved
 * to another store since (MAG-001).
 */
export const restore = authedMutation({
  args: { removedId: v.id("removedStores") },
  returns: v.id("stores"),
  handler: async (ctx, args) => {
    const removed = await ctx.db.get("removedStores", args.removedId);
    if (!removed) {
      throw appError("REMOVED_STORE_NOT_FOUND", "Deleted store not found.");
    }
    await requireList(ctx, removed.groupId, removed.listId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const existing = await ctx.db
      .query("stores")
      .withIndex("by_groupId_and_listId_and_order", (q) =>
        q.eq("groupId", removed.groupId).eq("listId", removed.listId),
      )
      .take(MAX_STORES_PER_LIST);
    if (existing.length >= MAX_STORES_PER_LIST) {
      throw appError(
        "TOO_MANY_STORES",
        "This list has reached the store limit.",
      );
    }
    const normalizedName = normalizeItemName(removed.name);
    if (existing.some((s) => normalizeItemName(s.name) === normalizedName)) {
      throw appError(
        "STORE_NAME_TAKEN",
        "A store with this name already exists.",
      );
    }

    const { _id, _creationTime, itemIds, itemOrderIds, ...fields } = removed;
    const storeId = await ctx.db.insert("stores", fields);
    for (const itemId of itemIds) {
      const item = await ctx.db.get("items", itemId);
      if (item && item.storeId === undefined) {
        await ctx.db.patch("items", itemId, { storeId });
      }
    }
    for (const itemOrderId of itemOrderIds) {
      const row = await ctx.db.get("itemOrders", itemOrderId);
      if (row && row.storeId === undefined) {
        await ctx.db.patch("itemOrders", itemOrderId, { storeId });
      }
    }
    await ctx.db.delete("removedStores", _id);
    return storeId;
  },
});

/** Makes a deletion final once it can no longer be undone. */
export const purgeRemoved = internalMutation({
  args: { removedId: v.id("removedStores") },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (await ctx.db.get("removedStores", args.removedId)) {
      await ctx.db.delete("removedStores", args.removedId);
    }
    return null;
  },
});
