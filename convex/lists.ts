import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { MAX_ACTIVE_ITEMS, activeItems, nextOrder } from "./items";
import { MAX_LISTS_PER_GROUP, requireMember } from "./lib/access";
import { appError } from "./lib/errors";
import { authedMutation, authedQuery } from "./lib/functions";
import { normalizeItemName } from "./lib/itemText";
import { secondaryLists } from "./lib/lists";
import { enforceRateLimit } from "./lib/rateLimit";
import { cleanText } from "./lib/validation";

const CLEANUP_BATCH_SIZE = 200;

const listValidator = v.object({
  _id: v.id("lists"),
  _creationTime: v.number(),
  groupId: v.id("groups"),
  name: v.string(),
});

/** The group's secondary lists, oldest first. Its main list has no document. */
export const list = authedQuery({
  args: { groupId: v.id("groups") },
  returns: v.array(listValidator),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    return await secondaryLists(ctx, args.groupId);
  },
});

async function getListForMember(
  ctx: QueryCtx,
  listId: Id<"lists">,
  user: Doc<"users">,
) {
  const found = await ctx.db.get("lists", listId);
  if (!found) {
    throw appError("LIST_NOT_FOUND", "List not found.");
  }
  await requireMember(ctx, found.groupId, user);
  return found;
}

/** Checks a name and returns it clean, unless another of `lists` has it. */
function freeName(name: string, lists: ReadonlyArray<Doc<"lists">>) {
  const clean = cleanText(name, "List name", { max: 80 });
  const normalized = normalizeItemName(clean);
  if (lists.some((l) => normalizeItemName(l.name) === normalized)) {
    throw appError("LIST_NAME_TAKEN", "A list with this name already exists.");
  }
  return clean;
}

export const create = authedMutation({
  args: { groupId: v.id("groups"), name: v.string() },
  returns: v.id("lists"),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const lists = await secondaryLists(ctx, args.groupId);
    const name = freeName(args.name, lists);
    if (lists.length >= MAX_LISTS_PER_GROUP) {
      throw appError(
        "TOO_MANY_LISTS",
        "This group has reached the list limit.",
      );
    }
    return await ctx.db.insert("lists", { groupId: args.groupId, name });
  },
});

export const rename = authedMutation({
  args: { listId: v.id("lists"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const current = await getListForMember(ctx, args.listId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const lists = await secondaryLists(ctx, current.groupId);
    const name = freeName(
      args.name,
      lists.filter((l) => l._id !== current._id),
    );
    await ctx.db.patch("lists", current._id, { name });
    return null;
  },
});

/**
 * Moves the items to do of a secondary list to the end of the main one, each
 * in the store the main list remembers for it (MAG-003). One already to do
 * there stays behind.
 */
async function keepItems(ctx: MutationCtx, from: Doc<"lists">) {
  const main = { groupId: from.groupId };
  const [items, mainItems] = await Promise.all([
    activeItems(ctx, { groupId: from.groupId, listId: from._id }),
    activeItems(ctx, main),
  ]);
  const listed = new Set(mainItems.map((i) => normalizeItemName(i.text)));
  const kept = items.filter((i) => !listed.has(normalizeItemName(i.text)));
  if (mainItems.length + kept.length > MAX_ACTIVE_ITEMS) {
    throw appError("LIST_FULL", "The main list has reached the item limit.");
  }
  let order = await nextOrder(ctx, main);
  for (const item of kept) {
    const remembered = await ctx.db
      .query("itemOrders")
      .withIndex("by_groupId_and_listId_and_normalizedText", (q) =>
        q
          .eq("groupId", from.groupId)
          .eq("listId", undefined)
          .eq("normalizedText", normalizeItemName(item.text)),
      )
      .unique();
    await ctx.db.patch("items", item._id, {
      listId: undefined,
      storeId: remembered?.storeId,
      order: order++,
    });
  }
}

/**
 * Deletes a secondary list at once, and what it holds in background batches.
 * With `keepItems`, its items to do join the main list first (LST-005).
 */
export const remove = authedMutation({
  args: { listId: v.id("lists"), keepItems: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const removed = await getListForMember(ctx, args.listId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    if (args.keepItems) {
      await keepItems(ctx, removed);
    }
    await ctx.db.delete("lists", removed._id);
    await ctx.scheduler.runAfter(0, internal.lists.deleteListData, {
      groupId: removed.groupId,
      listId: removed._id,
    });
    return null;
  },
});

/**
 * Removes everything a deleted list held, one batch per run. When you add a
 * table scoped by listId, delete its rows here too.
 */
export const deleteListData = internalMutation({
  args: { groupId: v.id("groups"), listId: v.id("lists") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const items = await ctx.db
      .query("items")
      .withIndex("by_groupId_and_listId_and_completed_and_order", (q) =>
        q.eq("groupId", args.groupId).eq("listId", args.listId),
      )
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of items) {
      await ctx.db.delete("items", doc._id);
    }
    const stores = await ctx.db
      .query("stores")
      .withIndex("by_groupId_and_listId_and_order", (q) =>
        q.eq("groupId", args.groupId).eq("listId", args.listId),
      )
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of stores) {
      await ctx.db.delete("stores", doc._id);
    }
    const itemOrders = await ctx.db
      .query("itemOrders")
      .withIndex("by_groupId_and_listId_and_normalizedText", (q) =>
        q.eq("groupId", args.groupId).eq("listId", args.listId),
      )
      .take(CLEANUP_BATCH_SIZE);
    for (const doc of itemOrders) {
      await ctx.db.delete("itemOrders", doc._id);
    }
    // Its deleted stores are purged by age (stores.purgeRemoved), and cannot
    // be put back without their list.
    if (
      items.length === CLEANUP_BATCH_SIZE ||
      stores.length === CLEANUP_BATCH_SIZE ||
      itemOrders.length === CLEANUP_BATCH_SIZE
    ) {
      await ctx.scheduler.runAfter(0, internal.lists.deleteListData, args);
    }
    return null;
  },
});
