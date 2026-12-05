import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { requireMember } from "./lib/access";
import { appError } from "./lib/errors";
import { authedMutation, authedQuery } from "./lib/functions";
import { COMMON_GROCERY_ITEMS } from "./lib/commonItems";
import {
  DEFAULT_CATALOG_ITEMS,
  buildOverrideMap,
  singularKeyVariants,
} from "./lib/itemEmoji";
import { normalizeItemName } from "./lib/itemText";
import { enforceRateLimit } from "./lib/rateLimit";
import {
  loadOverrides,
  loadOverridesMap,
  resolveDisplayEmoji,
  resolveItemEmojiForAdd,
} from "./emojiCatalog";
import { cleanText } from "./lib/validation";

// Bounds per group, so every read stays small.
const MAX_ACTIVE_ITEMS = 500;
const MAX_STORES = 20;
// Every store shows the same icon: no catalog for stores (yet).
const STORE_EMOJI = "🏪";
const MAX_COMPLETED_SHOWN = 100;
const MAX_REMEMBERED_ORDERS = 1000;
const MAX_ITEM_STATS = 1000;
const MAX_COOCCURRENCES = 2000;
const MAX_COOCCURRENCE_NEIGHBORS = 20;
const MAX_SUGGESTIONS_LIMIT = 30;
const DEFAULT_SUGGESTIONS_LIMIT = 16;

const itemValidator = v.object({
  _id: v.id("items"),
  _creationTime: v.number(),
  groupId: v.id("groups"),
  text: v.string(),
  completed: v.boolean(),
  createdBy: v.id("users"),
  order: v.optional(v.number()),
  emoji: v.optional(v.string()),
  kind: v.optional(v.literal("store")),
});

const suggestionValidator = v.object({
  text: v.string(),
  emoji: v.string(),
  reason: v.union(
    v.literal("paired"),
    v.literal("frequent"),
    v.literal("common"),
    v.literal("catalog"),
  ),
});

/** The group's items to do and its stores, in list order. */
async function activeItems(ctx: QueryCtx, groupId: Id<"groups">) {
  return await ctx.db
    .query("items")
    .withIndex("by_groupId_and_completed_and_order", (q) =>
      q.eq("groupId", groupId).eq("completed", false),
    )
    .take(MAX_ACTIVE_ITEMS + MAX_STORES);
}

function isStore(item: Doc<"items">) {
  return item.kind === "store";
}

/**
 * The name under which a row's place is remembered (ORD-001). Stores take
 * part, so an item remembered under a store goes back to it, but they never
 * mix with an item of the same name.
 */
function orderKey(item: Doc<"items">) {
  const normalized = normalizeItemName(item.text);
  return isStore(item) ? `store:${normalized}` : normalized;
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

/** Records item frequency and co-purchases with other currently active items. */
async function recordItemHistory(
  ctx: MutationCtx,
  groupId: Id<"groups">,
  text: string,
  existingActive: Array<Doc<"items">>,
) {
  const normalizedText = normalizeItemName(text);
  const now = Date.now();

  const existingStat = await ctx.db
    .query("itemStats")
    .withIndex("by_groupId_and_normalizedText", (q) =>
      q.eq("groupId", groupId).eq("normalizedText", normalizedText),
    )
    .unique();
  if (existingStat) {
    await ctx.db.patch("itemStats", existingStat._id, {
      text,
      count: existingStat.count + 1,
      lastAddedAt: now,
    });
  } else {
    const stats = await ctx.db
      .query("itemStats")
      .withIndex("by_groupId_and_normalizedText", (q) =>
        q.eq("groupId", groupId),
      )
      .take(MAX_ITEM_STATS);
    if (stats.length < MAX_ITEM_STATS) {
      await ctx.db.insert("itemStats", {
        groupId,
        normalizedText,
        text,
        count: 1,
        lastAddedAt: now,
      });
    }
  }

  // Pair with the most recently added unique active items on the list.
  const recentNeighbors: Array<string> = [];
  const seenNeighbors = new Set<string>([normalizedText]);
  const byNewest = [...existingActive].sort(
    (a, b) => b._creationTime - a._creationTime,
  );
  for (const item of byNewest) {
    const other = normalizeItemName(item.text);
    if (seenNeighbors.has(other)) {
      continue;
    }
    seenNeighbors.add(other);
    recentNeighbors.push(other);
    if (recentNeighbors.length >= MAX_COOCCURRENCE_NEIGHBORS) {
      break;
    }
  }

  if (recentNeighbors.length === 0) {
    return;
  }

  let totalPairs: number | undefined;
  for (const other of recentNeighbors) {
    const [itemA, itemB] =
      normalizedText < other
        ? [normalizedText, other]
        : [other, normalizedText];
    const existingPair = await ctx.db
      .query("itemCooccurrences")
      .withIndex("by_groupId_and_itemA_and_itemB", (q) =>
        q.eq("groupId", groupId).eq("itemA", itemA).eq("itemB", itemB),
      )
      .unique();
    if (existingPair) {
      await ctx.db.patch("itemCooccurrences", existingPair._id, {
        count: existingPair.count + 1,
      });
      continue;
    }
    if (totalPairs === undefined) {
      totalPairs = (
        await ctx.db
          .query("itemCooccurrences")
          .withIndex("by_groupId_and_itemA_and_itemB", (q) =>
            q.eq("groupId", groupId),
          )
          .take(MAX_COOCCURRENCES)
      ).length;
    }
    if (totalPairs < MAX_COOCCURRENCES) {
      await ctx.db.insert("itemCooccurrences", {
        groupId,
        itemA,
        itemB,
        count: 1,
      });
      totalPairs++;
    }
  }
}

/**
 * Computes the list `order` for inserting a new item at `insertIndex` among
 * `active`, renumbering `active` if there is no floating-point room left.
 */
async function orderAtIndex(
  ctx: MutationCtx,
  groupId: Id<"groups">,
  active: Array<Doc<"items">>,
  insertIndex: number,
) {
  if (insertIndex >= active.length) {
    return await nextOrder(ctx, groupId);
  }
  const previous = active[insertIndex - 1] as Doc<"items"> | undefined;
  const next = active[insertIndex] as Doc<"items"> | undefined;
  const low = previous ? previous.order : -1;
  const high = next ? next.order : (low ?? 0) + 2;
  if (low !== undefined && high !== undefined) {
    const mid = (low + high) / 2;
    if (mid > low && mid < high) {
      return mid;
    }
  }
  // Renumber active items leaving a slot at `insertIndex`.
  for (const [i, item] of active.entries()) {
    const order = i < insertIndex ? i : i + 1;
    if (item.order !== order) {
      await ctx.db.patch("items", item._id, { order });
    }
  }
  return insertIndex;
}

/**
 * Finds where a newly added item should be placed among `active` according to
 * the group's remembered manual order, or `active.length` when no remembered
 * order applies.
 */
async function rememberedInsertIndex(
  ctx: QueryCtx,
  groupId: Id<"groups">,
  normalizedText: string,
  active: Array<Doc<"items">>,
) {
  if (active.length === 0) {
    return 0;
  }
  const own = await ctx.db
    .query("itemOrders")
    .withIndex("by_groupId_and_normalizedText", (q) =>
      q.eq("groupId", groupId).eq("normalizedText", normalizedText),
    )
    .unique();
  if (!own) {
    return active.length;
  }

  const saved = await ctx.db
    .query("itemOrders")
    .withIndex("by_groupId_and_rank", (q) => q.eq("groupId", groupId))
    .take(MAX_REMEMBERED_ORDERS);
  const rankByName = new Map(
    saved.map((row) => [row.normalizedText, row.rank]),
  );

  let lastBefore = -1;
  for (const [i, item] of active.entries()) {
    const rank = rankByName.get(orderKey(item));
    if (rank === undefined) {
      continue;
    }
    if (rank > own.rank) {
      return i;
    }
    lastBefore = i;
  }
  return lastBefore >= 0 ? lastBefore + 1 : active.length;
}

type OrderEntry = {
  _id?: Id<"itemOrders">;
  normalizedText: string;
  rank: number;
};

/**
 * Updates the group's remembered item buying order after a manual move.
 * Places `moved` between its new immediate neighbors in `ordered` so future
 * additions restore this relative order until moved differently.
 */
async function recordManualOrder(
  ctx: MutationCtx,
  groupId: Id<"groups">,
  ordered: Array<Doc<"items">>,
  movedIndex: number,
) {
  const movedKey = orderKey(ordered[movedIndex]);
  let prevKey: string | undefined;
  for (let i = movedIndex - 1; i >= 0; i--) {
    const key = orderKey(ordered[i]);
    if (key !== movedKey) {
      prevKey = key;
      break;
    }
  }
  let nextKey: string | undefined;
  for (let i = movedIndex + 1; i < ordered.length; i++) {
    const key = orderKey(ordered[i]);
    if (key !== movedKey) {
      nextKey = key;
      break;
    }
  }
  if (!prevKey && !nextKey) {
    return;
  }

  const saved = await ctx.db
    .query("itemOrders")
    .withIndex("by_groupId_and_rank", (q) => q.eq("groupId", groupId))
    .take(MAX_REMEMBERED_ORDERS);

  const entries: Array<OrderEntry> = saved.map((row) => ({
    _id: row._id,
    normalizedText: row.normalizedText,
    rank: row.rank,
  }));
  const findIdx = (key: string) =>
    entries.findIndex((e) => e.normalizedText === key);

  // Remove the moved entry first so neighbor placement is unaffected by its old spot.
  const existingMovedIdx = findIdx(movedKey);
  const existingMoved =
    existingMovedIdx >= 0 ? entries.splice(existingMovedIdx, 1)[0] : undefined;

  const insertAt = (idx: number, entry: OrderEntry) => {
    entries.splice(idx, 0, entry);
  };

  // Ensure the immediate neighbors are present in the remembered sequence.
  if (prevKey && findIdx(prevKey) === -1) {
    const nextIdx = nextKey ? findIdx(nextKey) : -1;
    insertAt(nextIdx >= 0 ? nextIdx : entries.length, {
      normalizedText: prevKey,
      rank: 0,
    });
  }
  if (nextKey && findIdx(nextKey) === -1) {
    const prevIdx = prevKey ? findIdx(prevKey) : -1;
    insertAt(prevIdx >= 0 ? prevIdx + 1 : entries.length, {
      normalizedText: nextKey,
      rank: 0,
    });
  }

  // If both neighbors exist but are inverted relative to the new list order,
  // place nextKey right after prevKey so prevKey < movedKey < nextKey holds.
  if (prevKey && nextKey) {
    const prevIdx = findIdx(prevKey);
    const nextIdx = findIdx(nextKey);
    if (prevIdx >= 0 && nextIdx >= 0 && prevIdx > nextIdx) {
      const [nextEntry] = entries.splice(nextIdx, 1);
      insertAt(findIdx(prevKey) + 1, nextEntry);
    }
  }

  // Place movedKey directly after prevKey, or directly before nextKey.
  const movedEntry: OrderEntry = existingMoved ?? {
    normalizedText: movedKey,
    rank: 0,
  };
  if (prevKey) {
    insertAt(findIdx(prevKey) + 1, movedEntry);
  } else if (nextKey) {
    insertAt(findIdx(nextKey), movedEntry);
  }

  // Enforce the per-group cap on new entries.
  const existingCount = saved.length;
  const newEntriesCount = entries.filter((e) => !e._id).length;
  if (existingCount + newEntriesCount > MAX_REMEMBERED_ORDERS) {
    return;
  }

  // Assign ranks cleanly: renumber if any entry is newly inserted or out of order,
  // otherwise patch only the moved entry with the midpoint between its neighbors.
  const isStrictlyIncreasing = entries.every(
    (entry, idx) =>
      entry._id !== undefined &&
      (idx === 0 || entries[idx - 1].rank < entry.rank),
  );
  if (!isStrictlyIncreasing) {
    const movedPos = findIdx(movedKey);
    const allExistingExceptMoved = entries.every(
      (e, idx) => idx === movedPos || e._id !== undefined,
    );
    const othersIncreasing = entries
      .filter((_, idx) => idx !== movedPos)
      .every((e, idx, arr) => idx === 0 || arr[idx - 1].rank < e.rank);

    if (allExistingExceptMoved && othersIncreasing) {
      const low =
        movedPos > 0
          ? entries[movedPos - 1].rank
          : entries[movedPos + 1].rank - 2;
      const high =
        movedPos < entries.length - 1
          ? entries[movedPos + 1].rank
          : entries[movedPos - 1].rank + 2;
      const mid = (low + high) / 2;
      if (mid > low && mid < high) {
        if (movedEntry._id) {
          await ctx.db.patch("itemOrders", movedEntry._id, { rank: mid });
        } else {
          await ctx.db.insert("itemOrders", {
            groupId,
            normalizedText: movedEntry.normalizedText,
            rank: mid,
          });
        }
        return;
      }
    }

    for (const [rank, entry] of entries.entries()) {
      if (entry._id) {
        if (entry.rank !== rank) {
          await ctx.db.patch("itemOrders", entry._id, { rank });
        }
      } else {
        await ctx.db.insert("itemOrders", {
          groupId,
          normalizedText: entry.normalizedText,
          rank,
        });
      }
    }
  }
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
    const [active, completed, overrides] = await Promise.all([
      activeItems(ctx, args.groupId),
      ctx.db
        .query("items")
        .withIndex("by_groupId_and_completed_and_order", (q) =>
          q.eq("groupId", args.groupId).eq("completed", true),
        )
        .order("desc")
        .take(MAX_COMPLETED_SHOWN),
      loadOverridesMap(ctx),
    ]);
    const withEmoji = (item: Doc<"items">) => ({
      ...item,
      emoji: isStore(item)
        ? STORE_EMOJI
        : resolveDisplayEmoji(item.text, overrides),
    });
    return {
      active: active.map(withEmoji),
      completed: completed.map(withEmoji),
    };
  },
});

function itemDedupeKeys(text: string): Array<string> {
  const normalized = normalizeItemName(text);
  return [normalized, ...singularKeyVariants(normalized)];
}

function hasAnyDedupeKey(set: ReadonlySet<string>, text: string): boolean {
  return itemDedupeKeys(text).some((key) => set.has(key));
}

function addAllDedupeKeys(set: Set<string>, text: string): void {
  for (const key of itemDedupeKeys(text)) {
    set.add(key);
  }
}

/**
 * Ranks how well `label` matches `normalizedQuery`:
 * 0 = prefix match, 1 = word-prefix match, 2 = substring match, null = no match.
 */
function queryMatchRank(label: string, normalizedQuery: string): number | null {
  if (!normalizedQuery) {
    return 0;
  }
  const normalized = normalizeItemName(label);
  if (normalized.startsWith(normalizedQuery)) {
    return 0;
  }
  if (normalized.split(" ").some((word) => word.startsWith(normalizedQuery))) {
    return 1;
  }
  if (normalized.includes(normalizedQuery)) {
    return 2;
  }
  return null;
}

export const suggestions = authedQuery({
  args: {
    groupId: v.id("groups"),
    limit: v.optional(v.number()),
    query: v.optional(v.string()),
  },
  returns: v.array(suggestionValidator),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    const limit = Math.min(
      Math.max(Math.floor(args.limit ?? DEFAULT_SUGGESTIONS_LIMIT), 1),
      MAX_SUGGESTIONS_LIMIT,
    );
    const normalizedQuery = args.query ? normalizeItemName(args.query) : "";

    const [activeRows, topStats, overrides] = await Promise.all([
      activeItems(ctx, args.groupId),
      ctx.db
        .query("itemStats")
        .withIndex("by_groupId_and_count", (q) => q.eq("groupId", args.groupId))
        .order("desc")
        .take(normalizedQuery ? MAX_ITEM_STATS : 100),
      loadOverrides(ctx),
    ]);
    const active = activeRows.filter((item) => !isStore(item));
    const overrideMap = buildOverrideMap(overrides);
    const activeKeys = new Set<string>();
    for (const item of active) {
      addAllDedupeKeys(activeKeys, item.text);
    }
    const statByKey = new Map(topStats.map((s) => [s.normalizedText, s]));

    // Score items often bought together with the most recent active items.
    const recentActiveKeys: Array<string> = [];
    const seenActive = new Set<string>();
    const byNewest = [...active].sort(
      (a, b) => b._creationTime - a._creationTime,
    );
    for (const item of byNewest) {
      const key = normalizeItemName(item.text);
      if (seenActive.has(key)) {
        continue;
      }
      seenActive.add(key);
      recentActiveKeys.push(key);
      if (recentActiveKeys.length >= MAX_COOCCURRENCE_NEIGHBORS) {
        break;
      }
    }

    const pairScores = new Map<string, number>();
    for (const activeKey of recentActiveKeys) {
      const asA = await ctx.db
        .query("itemCooccurrences")
        .withIndex("by_groupId_and_itemA_and_itemB", (q) =>
          q.eq("groupId", args.groupId).eq("itemA", activeKey),
        )
        .take(30);
      for (const pair of asA) {
        if (!activeKeys.has(pair.itemB)) {
          pairScores.set(
            pair.itemB,
            (pairScores.get(pair.itemB) ?? 0) + pair.count,
          );
        }
      }
      const asB = await ctx.db
        .query("itemCooccurrences")
        .withIndex("by_groupId_and_itemB", (q) =>
          q.eq("groupId", args.groupId).eq("itemB", activeKey),
        )
        .take(30);
      for (const pair of asB) {
        if (!activeKeys.has(pair.itemA)) {
          pairScores.set(
            pair.itemA,
            (pairScores.get(pair.itemA) ?? 0) + pair.count,
          );
        }
      }
    }

    const result: Array<{
      text: string;
      emoji: string;
      reason: "paired" | "frequent" | "common" | "catalog";
    }> = [];
    const chosenKeys = new Set<string>(activeKeys);

    const pushCandidate = (
      text: string,
      reason: "paired" | "frequent" | "common" | "catalog",
    ) => {
      if (result.length >= limit || hasAnyDedupeKey(chosenKeys, text)) {
        return;
      }
      addAllDedupeKeys(chosenKeys, text);
      result.push({
        text,
        emoji: resolveDisplayEmoji(text, overrideMap),
        reason,
      });
    };

    // 1. Items often bought together with items currently on the list.
    const pairedCandidates: Array<{
      text: string;
      rank: number;
      score: number;
      freq: number;
    }> = [];
    for (const [key, score] of pairScores.entries()) {
      let stat = statByKey.get(key);
      if (!stat) {
        const fetched = await ctx.db
          .query("itemStats")
          .withIndex("by_groupId_and_normalizedText", (q) =>
            q.eq("groupId", args.groupId).eq("normalizedText", key),
          )
          .unique();
        if (fetched) {
          stat = fetched;
        }
      }
      if (!stat) {
        continue;
      }
      const rank = queryMatchRank(stat.text, normalizedQuery);
      if (rank === null) {
        continue;
      }
      pairedCandidates.push({
        text: stat.text,
        rank,
        score,
        freq: stat.count,
      });
    }
    pairedCandidates.sort((a, b) => {
      if (a.rank !== b.rank) {
        return a.rank - b.rank;
      }
      if (a.score !== b.score) {
        return b.score - a.score;
      }
      return b.freq - a.freq;
    });
    for (const candidate of pairedCandidates) {
      if (result.length >= limit) {
        break;
      }
      pushCandidate(candidate.text, "paired");
    }

    // 2. Group's own frequently bought items.
    const frequentCandidates = topStats
      .map((stat) => ({
        stat,
        rank: queryMatchRank(stat.text, normalizedQuery),
      }))
      .filter(
        (entry): entry is { stat: (typeof topStats)[number]; rank: number } =>
          entry.rank !== null,
      )
      .sort((a, b) => {
        if (a.rank !== b.rank) {
          return a.rank - b.rank;
        }
        if (a.stat.count !== b.stat.count) {
          return b.stat.count - a.stat.count;
        }
        return b.stat.lastAddedAt - a.stat.lastAddedAt;
      });
    for (const { stat } of frequentCandidates) {
      if (result.length >= limit) {
        break;
      }
      pushCandidate(stat.text, "frequent");
    }

    // 3. Everyday common staples as fallback.
    const commonCandidates = COMMON_GROCERY_ITEMS.map((staple, idx) => ({
      staple,
      idx,
      rank: queryMatchRank(staple, normalizedQuery),
    }))
      .filter(
        (entry): entry is { staple: string; idx: number; rank: number } =>
          entry.rank !== null,
      )
      .sort((a, b) => a.rank - b.rank || a.idx - b.idx);
    for (const { staple } of commonCandidates) {
      if (result.length >= limit) {
        break;
      }
      pushCandidate(staple, "common");
    }

    // 4. When typing, enrich from custom admin catalog entries and default catalog items.
    if (normalizedQuery && result.length < limit) {
      const catalogCandidates: Array<{ label: string; rank: number }> = [];
      for (const override of overrides) {
        const rank = queryMatchRank(override.label, normalizedQuery);
        if (rank !== null) {
          catalogCandidates.push({ label: override.label, rank });
        }
      }
      for (const entry of DEFAULT_CATALOG_ITEMS) {
        const rank = queryMatchRank(entry.label, normalizedQuery);
        if (rank !== null) {
          catalogCandidates.push({ label: entry.label, rank });
        }
      }
      catalogCandidates.sort(
        (a, b) => a.rank - b.rank || a.label.localeCompare(b.label, "fr"),
      );
      for (const { label } of catalogCandidates) {
        if (result.length >= limit) {
          break;
        }
        pushCandidate(label, "catalog");
      }
    }

    return result;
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
    const things = active.filter((item) => !isStore(item));
    if (things.length >= MAX_ACTIVE_ITEMS) {
      throw appError("CONFLICT", "This list is full.");
    }
    const normalizedText = normalizeItemName(text);
    const insertIndex = await rememberedInsertIndex(
      ctx,
      args.groupId,
      normalizedText,
      active,
    );
    const order = await orderAtIndex(ctx, args.groupId, active, insertIndex);
    const emoji = await resolveItemEmojiForAdd(ctx, text);
    const itemId = await ctx.db.insert("items", {
      groupId: args.groupId,
      text,
      completed: false,
      createdBy: ctx.user._id,
      order,
      emoji,
    });
    await recordItemHistory(ctx, args.groupId, text, things);
    return itemId;
  },
});

/**
 * Adds a store heading at the end of the list, filing a to-do item under it
 * in the same go: a store is created by filing an item (MAG-001, MAG-004).
 */
export const addStore = authedMutation({
  args: {
    groupId: v.id("groups"),
    name: v.string(),
    itemId: v.id("items"),
  },
  returns: v.id("items"),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const name = cleanText(args.name, "Store", { max: 60 });
    const item = await ctx.db.get("items", args.itemId);
    if (!item || item.groupId !== args.groupId) {
      throw appError("NOT_FOUND", "Item not found.");
    }
    if (item.completed || isStore(item)) {
      throw appError("CONFLICT", "Only a to-do item can be filed.");
    }
    const stores = (await activeItems(ctx, args.groupId)).filter(isStore);
    if (stores.length >= MAX_STORES) {
      throw appError("CONFLICT", "This list has too many stores.");
    }
    const normalized = normalizeItemName(name);
    if (stores.some((store) => normalizeItemName(store.text) === normalized)) {
      throw appError("CONFLICT", "This list already has this store.");
    }
    const storeId = await ctx.db.insert("items", {
      groupId: args.groupId,
      text: name,
      completed: false,
      createdBy: ctx.user._id,
      order: await nextOrder(ctx, args.groupId),
      kind: "store",
    });
    await placeItem(ctx, item, null, await activeItems(ctx, args.groupId));
    return storeId;
  },
});

export const setCompleted = authedMutation({
  args: { itemId: v.id("items"), completed: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const item = await getItemForMember(ctx, args.itemId, ctx.user);
    if (isStore(item)) {
      throw appError("CONFLICT", "A store is never done.");
    }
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

    const active = await activeItems(ctx, item.groupId);
    if (isStore(item)) {
      await moveStore(ctx, item, args.beforeItemId, active);
      return null;
    }
    await placeItem(ctx, item, args.beforeItemId, active);
    return null;
  },
});

/** Puts a to-do item before another one (or at the end) and remembers it. */
async function placeItem(
  ctx: MutationCtx,
  item: Doc<"items">,
  beforeItemId: Id<"items"> | null,
  active: Array<Doc<"items">>,
) {
  const others = active.filter((i) => i._id !== item._id);
  const index =
    beforeItemId === null
      ? others.length
      : others.findIndex((i) => i._id === beforeItemId);
  const previous = others[index - 1] as Doc<"items"> | undefined;
  const next = others[index] as Doc<"items"> | undefined;
  const ordered = [...others.slice(0, index), item, ...others.slice(index)];

  // Usually one write: the item takes a place between its new neighbors.
  const low = previous ? previous.order : -1;
  const high = next ? next.order : (low ?? 0) + 2;
  let moved = false;
  if (low !== undefined && high !== undefined) {
    const order = (low + high) / 2;
    if (order > low && order < high) {
      await ctx.db.patch("items", item._id, { order });
      moved = true;
    }
  }

  // No room left between them, or items without a place: number them all.
  if (!moved) {
    for (const [order, i] of ordered.entries()) {
      if (i.order !== order) {
        await ctx.db.patch("items", i._id, { order });
      }
    }
  }

  await recordManualOrder(ctx, item.groupId, ordered, index);
}

/**
 * Moves a store and the items below it (up to the next store) before
 * another store, to the very top of the list or to its end (MAG-002).
 */
async function moveStore(
  ctx: MutationCtx,
  store: Doc<"items">,
  beforeItemId: Id<"items"> | null,
  active: Array<Doc<"items">>,
) {
  const start = active.findIndex((i) => i._id === store._id);
  let end = start + 1;
  while (end < active.length && !isStore(active[end])) {
    end++;
  }
  const block = active.slice(start, end);
  const others = [...active.slice(0, start), ...active.slice(end)];
  const index =
    beforeItemId === null
      ? others.length
      : others.findIndex((i) => i._id === beforeItemId);
  if (index === -1) {
    // The target is one of the store's own items: nothing moves.
    return;
  }
  // Before another store, or at the very top: there it takes the items
  // that had no store. Never into the middle of a store.
  if (beforeItemId !== null && index > 0 && !isStore(others[index])) {
    throw appError("CONFLICT", "A store moves before another store.");
  }
  const ordered = [...others.slice(0, index), ...block, ...others.slice(index)];

  // Usually one write per row of the block, spread between its new neighbors.
  const low = index > 0 ? others[index - 1].order : -1;
  const high = index < others.length ? others[index].order : (low ?? 0) + 2;
  const step =
    low !== undefined && high !== undefined
      ? (high - low) / (block.length + 1)
      : 0;
  const places = block.map((_, k) => (low ?? 0) + step * (k + 1));
  const fits =
    step > 0 &&
    places.every(
      (place, k) => place > (k === 0 ? low! : places[k - 1]) && place < high!,
    );
  if (fits) {
    for (const [k, row] of block.entries()) {
      await ctx.db.patch("items", row._id, { order: places[k] });
    }
  } else {
    for (const [order, row] of ordered.entries()) {
      if (row.order !== order) {
        await ctx.db.patch("items", row._id, { order });
      }
    }
  }
}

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
