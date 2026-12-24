import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { listIdArg, requireList, requireMember } from "./lib/access";
import { applyOnce, changeIdArg } from "./lib/applyOnce";
import { appError } from "./lib/errors";
import { authedMutation, authedQuery } from "./lib/functions";
import { COMMON_GROCERY_ITEMS } from "./lib/commonItems";
import {
  DEFAULT_CATALOG_ITEMS,
  buildOverrideMap,
  resolveDisplayEmoji,
  singularKeyVariants,
} from "./lib/itemEmoji";
import { orderBetween, rememberedIndex } from "./lib/itemPlacement";
import { normalizeItemName } from "./lib/itemText";
import { enforceRateLimit } from "./lib/rateLimit";
import {
  loadGroupEmojis,
  loadGroupEmojiMap,
  resolveItemEmojiForAdd,
} from "./emojiCatalog";
import { cleanText } from "./lib/validation";

// Bounds per group, so every read stays small.
export const MAX_ACTIVE_ITEMS = 500;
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
  listId: v.optional(v.id("lists")),
  text: v.string(),
  completed: v.boolean(),
  createdBy: v.id("users"),
  order: v.optional(v.number()),
  emoji: v.optional(v.string()),
  storeId: v.optional(v.id("stores")),
  completedAt: v.optional(v.number()),
  clientId: v.optional(v.string()),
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

/** A list of a group; without `listId`, its main one. */
type ListRef = { groupId: Id<"groups">; listId?: Id<"lists"> };

/** The items to do of a list, in its order. */
export async function activeItems(ctx: QueryCtx, list: ListRef) {
  return await ctx.db
    .query("items")
    .withIndex("by_groupId_and_listId_and_completed_and_order", (q) =>
      q
        .eq("groupId", list.groupId)
        .eq("listId", list.listId)
        .eq("completed", false),
    )
    .take(MAX_ACTIVE_ITEMS);
}

/** The place after every item, done ones included, so an item added goes last. */
export async function nextOrder(ctx: QueryCtx, list: ListRef) {
  let max = -1;
  for (const completed of [false, true]) {
    const last = await ctx.db
      .query("items")
      .withIndex("by_groupId_and_listId_and_completed_and_order", (q) =>
        q
          .eq("groupId", list.groupId)
          .eq("listId", list.listId)
          .eq("completed", completed),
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
  list: ListRef,
  active: Array<Doc<"items">>,
  insertIndex: number,
) {
  if (insertIndex >= active.length) {
    return await nextOrder(ctx, list);
  }
  const previous = active[insertIndex - 1] as Doc<"items"> | undefined;
  const next = active[insertIndex] as Doc<"items"> | undefined;
  const between = orderBetween(previous, next);
  if (between !== undefined) {
    return between;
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

function isSameList(a: ListRef, b: ListRef) {
  return a.groupId === b.groupId && a.listId === b.listId;
}

/**
 * Finds the remembered store and insertion index for a newly added item
 * among `active`. If `explicitStoreId` is provided, it takes precedence.
 */
async function rememberedPlacement(
  ctx: QueryCtx,
  list: ListRef,
  normalizedText: string,
  active: Array<Doc<"items">>,
  explicitStoreId?: Id<"stores">,
) {
  const own = await ctx.db
    .query("itemOrders")
    .withIndex("by_groupId_and_listId_and_normalizedText", (q) =>
      q
        .eq("groupId", list.groupId)
        .eq("listId", list.listId)
        .eq("normalizedText", normalizedText),
    )
    .unique();

  let storeId: Id<"stores"> | undefined = explicitStoreId;
  if (storeId === undefined && own?.storeId !== undefined) {
    const store = await ctx.db.get("stores", own.storeId);
    if (store && isSameList(store, list)) {
      storeId = store._id;
    }
  }

  const activeInStore = active.filter((item) => item.storeId === storeId);
  if (activeInStore.length === 0 || !own) {
    return {
      storeId,
      activeInStore,
      insertIndex: activeInStore.length,
    };
  }

  const saved = await ctx.db
    .query("itemOrders")
    .withIndex("by_groupId_and_listId_and_rank", (q) =>
      q.eq("groupId", list.groupId).eq("listId", list.listId),
    )
    .take(MAX_REMEMBERED_ORDERS);
  const rankByName = new Map(
    saved.map((row) => [row.normalizedText, row.rank]),
  );

  return {
    storeId,
    activeInStore,
    insertIndex: rememberedIndex(
      own.rank,
      activeInStore.map((item) => rankByName.get(normalizeItemName(item.text))),
    ),
  };
}

type OrderEntry = {
  _id?: Id<"itemOrders">;
  normalizedText: string;
  rank: number;
  storeId?: Id<"stores">;
};

/**
 * Updates the list's remembered item buying order and store after a manual
 * move. Places `moved` between its new immediate neighbors in `ordered`
 * (within `targetStoreId`) so future additions restore both store and order.
 */
async function recordManualOrder(
  ctx: MutationCtx,
  list: ListRef,
  ordered: Array<Doc<"items">>,
  movedIndex: number,
  targetStoreId: Id<"stores"> | undefined,
) {
  const movedKey = normalizeItemName(ordered[movedIndex].text);
  let prevKey: string | undefined;
  for (let i = movedIndex - 1; i >= 0; i--) {
    const key = normalizeItemName(ordered[i].text);
    if (key !== movedKey) {
      prevKey = key;
      break;
    }
  }
  let nextKey: string | undefined;
  for (let i = movedIndex + 1; i < ordered.length; i++) {
    const key = normalizeItemName(ordered[i].text);
    if (key !== movedKey) {
      nextKey = key;
      break;
    }
  }

  const saved = await ctx.db
    .query("itemOrders")
    .withIndex("by_groupId_and_listId_and_rank", (q) =>
      q.eq("groupId", list.groupId).eq("listId", list.listId),
    )
    .take(MAX_REMEMBERED_ORDERS);

  // Moving an item into an empty store (no neighbors) still remembers its store.
  if (!prevKey && !nextKey) {
    const existing = saved.find((row) => row.normalizedText === movedKey);
    if (existing) {
      if (existing.storeId !== targetStoreId) {
        await ctx.db.patch("itemOrders", existing._id, {
          storeId: targetStoreId,
        });
      }
    } else if (
      targetStoreId !== undefined &&
      saved.length < MAX_REMEMBERED_ORDERS
    ) {
      const maxRank = saved.reduce((max, row) => Math.max(max, row.rank), -1);
      await ctx.db.insert("itemOrders", {
        groupId: list.groupId,
        listId: list.listId,
        normalizedText: movedKey,
        rank: Math.floor(maxRank) + 1,
        storeId: targetStoreId,
      });
    }
    return;
  }

  const entries: Array<OrderEntry> = saved.map((row) => ({
    _id: row._id,
    normalizedText: row.normalizedText,
    rank: row.rank,
    storeId: row.storeId,
  }));
  const findIdx = (key: string) =>
    entries.findIndex((e) => e.normalizedText === key);

  // Remove the moved entry first so neighbor placement is unaffected by its old spot.
  const existingMovedIdx = findIdx(movedKey);
  const existingMoved =
    existingMovedIdx >= 0 ? entries.splice(existingMovedIdx, 1)[0] : undefined;
  const previousMovedStoreId = existingMoved?.storeId;

  const insertAt = (idx: number, entry: OrderEntry) => {
    entries.splice(idx, 0, entry);
  };

  // Ensure the immediate neighbors are present in the remembered sequence.
  if (prevKey && findIdx(prevKey) === -1) {
    const nextIdx = nextKey ? findIdx(nextKey) : -1;
    insertAt(nextIdx >= 0 ? nextIdx : entries.length, {
      normalizedText: prevKey,
      rank: 0,
      storeId: targetStoreId,
    });
  }
  if (nextKey && findIdx(nextKey) === -1) {
    const prevIdx = prevKey ? findIdx(prevKey) : -1;
    insertAt(prevIdx >= 0 ? prevIdx + 1 : entries.length, {
      normalizedText: nextKey,
      rank: 0,
      storeId: targetStoreId,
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
  const movedEntry: OrderEntry = existingMoved
    ? { ...existingMoved, storeId: targetStoreId }
    : {
        normalizedText: movedKey,
        rank: 0,
        storeId: targetStoreId,
      };
  if (prevKey) {
    insertAt(findIdx(prevKey) + 1, movedEntry);
  } else if (nextKey) {
    insertAt(findIdx(nextKey), movedEntry);
  }

  // Enforce the per-list cap on new entries.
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
  if (isStrictlyIncreasing) {
    if (movedEntry._id && previousMovedStoreId !== targetStoreId) {
      await ctx.db.patch("itemOrders", movedEntry._id, {
        storeId: targetStoreId,
      });
    }
    return;
  }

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
        await ctx.db.patch("itemOrders", movedEntry._id, {
          rank: mid,
          storeId: targetStoreId,
        });
      } else {
        await ctx.db.insert("itemOrders", {
          groupId: list.groupId,
          listId: list.listId,
          normalizedText: movedEntry.normalizedText,
          rank: mid,
          storeId: targetStoreId,
        });
      }
      return;
    }
  }

  for (const [rank, entry] of entries.entries()) {
    if (entry._id) {
      const storeChanged =
        entry._id === movedEntry._id && previousMovedStoreId !== targetStoreId;
      if (entry.rank !== rank || storeChanged) {
        await ctx.db.patch("itemOrders", entry._id, {
          rank,
          ...(entry._id === movedEntry._id ? { storeId: targetStoreId } : {}),
        });
      }
    } else {
      await ctx.db.insert("itemOrders", {
        groupId: list.groupId,
        listId: list.listId,
        normalizedText: entry.normalizedText,
        rank,
        storeId: entry.storeId,
      });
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
    throw appError("ITEM_NOT_FOUND", "Item not found.");
  }
  await requireMember(ctx, item.groupId, user);
  return item;
}

export const list = authedQuery({
  args: { groupId: v.id("groups"), ...listIdArg },
  returns: v.object({
    active: v.array(itemValidator),
    completed: v.array(itemValidator),
  }),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    const [active, completed, overrides] = await Promise.all([
      activeItems(ctx, args),
      ctx.db
        .query("items")
        .withIndex("by_groupId_and_listId_and_completed_and_completedAt", (q) =>
          q
            .eq("groupId", args.groupId)
            .eq("listId", args.listId)
            .eq("completed", true),
        )
        .order("desc")
        .take(MAX_COMPLETED_SHOWN),
      loadGroupEmojiMap(ctx, args.groupId),
    ]);
    const withEmoji = (item: Doc<"items">) => ({
      ...item,
      emoji: resolveDisplayEmoji(item.text, overrides),
    });
    return {
      active: active.map(withEmoji),
      completed: completed.map(withEmoji),
    };
  },
});

/**
 * What the group remembers of a list's items: their place and store (ORD-001,
 * MAG-003) and the emojis it chose (EMJ-005). The app keeps it on the device
 * to place an item right away, even without network (OFF-001).
 */
export const memory = authedQuery({
  args: { groupId: v.id("groups"), ...listIdArg },
  returns: v.object({
    places: v.array(
      v.object({
        normalizedText: v.string(),
        rank: v.number(),
        storeId: v.optional(v.id("stores")),
      }),
    ),
    emojis: v.array(
      v.object({ normalizedText: v.string(), emoji: v.string() }),
    ),
  }),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    const [places, emojis] = await Promise.all([
      ctx.db
        .query("itemOrders")
        .withIndex("by_groupId_and_listId_and_rank", (q) =>
          q.eq("groupId", args.groupId).eq("listId", args.listId),
        )
        .take(MAX_REMEMBERED_ORDERS),
      loadGroupEmojis(ctx, args.groupId),
    ]);
    return {
      places: places.map(({ normalizedText, rank, storeId }) => ({
        normalizedText,
        rank,
        storeId,
      })),
      emojis: emojis.map(({ normalizedText, emoji }) => ({
        normalizedText,
        emoji,
      })),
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
    ...listIdArg,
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

    const [active, topStats, overrides] = await Promise.all([
      activeItems(ctx, args),
      ctx.db
        .query("itemStats")
        .withIndex("by_groupId_and_count", (q) => q.eq("groupId", args.groupId))
        .order("desc")
        .take(normalizedQuery ? MAX_ITEM_STATS : 100),
      loadGroupEmojis(ctx, args.groupId),
    ]);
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
    await Promise.all(
      recentActiveKeys.map(async (key) => {
        const [asA, asB] = await Promise.all([
          ctx.db
            .query("itemCooccurrences")
            .withIndex("by_groupId_and_itemA_and_itemB", (q) =>
              q.eq("groupId", args.groupId).eq("itemA", key),
            )
            .take(50),
          ctx.db
            .query("itemCooccurrences")
            .withIndex("by_groupId_and_itemB", (q) =>
              q.eq("groupId", args.groupId).eq("itemB", key),
            )
            .take(50),
        ]);
        for (const row of asA) {
          if (!activeKeys.has(row.itemB)) {
            pairScores.set(
              row.itemB,
              (pairScores.get(row.itemB) ?? 0) + row.count,
            );
          }
        }
        for (const row of asB) {
          if (!activeKeys.has(row.itemA)) {
            pairScores.set(
              row.itemA,
              (pairScores.get(row.itemA) ?? 0) + row.count,
            );
          }
        }
      }),
    );

    // Resolve display text for paired items missing from the top stats batch.
    const missingPairKeys = [...pairScores.keys()].filter(
      (k) => !statByKey.has(k),
    );
    if (missingPairKeys.length > 0) {
      const fetched = await Promise.all(
        missingPairKeys.slice(0, 30).map((key) =>
          ctx.db
            .query("itemStats")
            .withIndex("by_groupId_and_normalizedText", (q) =>
              q.eq("groupId", args.groupId).eq("normalizedText", key),
            )
            .unique(),
        ),
      );
      for (const row of fetched) {
        if (row) {
          statByKey.set(row.normalizedText, row);
        }
      }
    }

    type Suggestion = {
      text: string;
      emoji: string;
      reason: "paired" | "frequent" | "common" | "catalog";
    };
    const seen = new Set<string>(activeKeys);

    if (!normalizedQuery) {
      const results: Array<Suggestion> = [];
      const push = (text: string, reason: Suggestion["reason"]) => {
        if (results.length >= limit || hasAnyDedupeKey(seen, text)) {
          return;
        }
        addAllDedupeKeys(seen, text);
        results.push({
          text,
          emoji: resolveDisplayEmoji(text, overrideMap),
          reason,
        });
      };

      // 1. Items often bought together with items currently on the list.
      const pairedSorted = [...pairScores.entries()].sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        const countA = statByKey.get(a[0])?.count ?? 0;
        const countB = statByKey.get(b[0])?.count ?? 0;
        return countB - countA;
      });
      for (const [key] of pairedSorted) {
        const stat = statByKey.get(key);
        if (stat) {
          push(stat.text, "paired");
        }
      }

      // 2. Group's most frequently added items.
      for (const stat of topStats) {
        push(stat.text, "frequent");
      }

      // 3. Curated everyday staples for new or quiet groups.
      for (const label of COMMON_GROCERY_ITEMS) {
        push(label, "common");
      }

      return results;
    }

    // Filtered search across history, the group's chosen emojis, common items, and
    // the default emoji catalog; sorted by match quality then source priority.
    const candidates: Array<{
      text: string;
      reason: Suggestion["reason"];
      matchRank: number;
      priority: number;
      score: number;
    }> = [];
    const seenCandidates = new Set<string>(activeKeys);
    const addCandidate = (
      text: string,
      reason: Suggestion["reason"],
      priority: number,
      score: number,
    ) => {
      if (hasAnyDedupeKey(seenCandidates, text)) {
        return;
      }
      const matchRank = queryMatchRank(text, normalizedQuery);
      if (matchRank === null) {
        return;
      }
      addAllDedupeKeys(seenCandidates, text);
      candidates.push({ text, reason, matchRank, priority, score });
    };

    for (const [key, score] of pairScores.entries()) {
      const stat = statByKey.get(key);
      if (stat) {
        addCandidate(stat.text, "paired", 0, score);
      }
    }
    for (const stat of topStats) {
      addCandidate(stat.text, "frequent", 1, stat.count);
    }
    for (const override of overrides) {
      addCandidate(override.label, "catalog", 2, 0);
    }
    for (const label of COMMON_GROCERY_ITEMS) {
      addCandidate(label, "common", 3, 0);
    }
    for (const entry of DEFAULT_CATALOG_ITEMS) {
      addCandidate(entry.label, "catalog", 4, 0);
    }

    candidates.sort((a, b) => {
      if (a.matchRank !== b.matchRank) return a.matchRank - b.matchRank;
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (b.score !== a.score) return b.score - a.score;
      return a.text.localeCompare(b.text, "fr");
    });

    return candidates.slice(0, limit).map(({ text, reason }) => ({
      text,
      emoji: resolveDisplayEmoji(text, overrideMap),
      reason,
    }));
  },
});

export const add = authedMutation({
  args: {
    ...changeIdArg,
    groupId: v.id("groups"),
    ...listIdArg,
    text: v.string(),
    storeId: v.optional(v.id("stores")),
  },
  returns: v.id("items"),
  handler: async (ctx, args) =>
    await applyOnce(ctx, args.changeId, async () => {
      await requireList(ctx, args.groupId, args.listId, ctx.user);
      await enforceRateLimit(ctx, "write", ctx.user._id);
      const text = cleanText(args.text, "Item", { max: 200 });
      const active = await activeItems(ctx, args);
      if (active.length >= MAX_ACTIVE_ITEMS) {
        throw appError("LIST_FULL", "This list has reached the item limit.");
      }
      if (args.storeId !== undefined) {
        const store = await ctx.db.get("stores", args.storeId);
        if (!store || !isSameList(store, args)) {
          throw appError("STORE_NOT_FOUND", "Store not found.");
        }
      }
      const { storeId, activeInStore, insertIndex } = await rememberedPlacement(
        ctx,
        args,
        normalizeItemName(text),
        active,
        args.storeId,
      );
      const [order, emoji] = await Promise.all([
        orderAtIndex(ctx, args, activeInStore, insertIndex),
        resolveItemEmojiForAdd(ctx, args.groupId, text),
      ]);
      const itemId = await ctx.db.insert("items", {
        groupId: args.groupId,
        listId: args.listId,
        text,
        completed: false,
        createdBy: ctx.user._id,
        order,
        emoji,
        clientId: args.changeId,
        ...(storeId !== undefined ? { storeId } : {}),
      });
      await recordItemHistory(ctx, args.groupId, text, active);
      return itemId;
    }),
});

/**
 * A rename is a correction: the new name joins the group's history, and a name
 * added only once (a typo) is forgotten, leaving its remembered store and
 * place to the new one.
 */
async function correctItemHistory(
  ctx: MutationCtx,
  item: Doc<"items">,
  text: string,
) {
  const { groupId } = item;
  const oldKey = normalizeItemName(item.text);
  const newKey = normalizeItemName(text);
  const oldStat = await ctx.db
    .query("itemStats")
    .withIndex("by_groupId_and_normalizedText", (q) =>
      q.eq("groupId", groupId).eq("normalizedText", oldKey),
    )
    .unique();

  // Same name, written differently: only its spelling changes.
  if (oldKey === newKey) {
    if (oldStat) {
      await ctx.db.patch("itemStats", oldStat._id, { text });
    }
    return;
  }

  if (oldStat && oldStat.count > 1) {
    await ctx.db.patch("itemStats", oldStat._id, { count: oldStat.count - 1 });
  } else if (oldStat) {
    await ctx.db.delete("itemStats", oldStat._id);
    const [oldOrder, newOrder] = await Promise.all(
      [oldKey, newKey].map((key) =>
        ctx.db
          .query("itemOrders")
          .withIndex("by_groupId_and_listId_and_normalizedText", (q) =>
            q
              .eq("groupId", groupId)
              .eq("listId", item.listId)
              .eq("normalizedText", key),
          )
          .unique(),
      ),
    );
    if (oldOrder && !newOrder) {
      await ctx.db.patch("itemOrders", oldOrder._id, {
        normalizedText: newKey,
      });
    }
  }

  const others = (await activeItems(ctx, item)).filter(
    (i) => i._id !== item._id,
  );
  await recordItemHistory(ctx, groupId, text, others);
}

/** Renames an item, which keeps its place, store and state. */
export const rename = authedMutation({
  args: {
    ...changeIdArg,
    itemId: v.id("items"),
    text: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) =>
    await applyOnce(ctx, args.changeId, async () => {
      const item = await getItemForMember(ctx, args.itemId, ctx.user);
      await enforceRateLimit(ctx, "write", ctx.user._id);
      const text = cleanText(args.text, "Item", { max: 200 });
      if (text === item.text) {
        return null;
      }
      await ctx.db.patch("items", item._id, {
        text,
        emoji: await resolveItemEmojiForAdd(ctx, item.groupId, text),
      });
      await correctItemHistory(ctx, item, text);
      return null;
    }),
});

export const setCompleted = authedMutation({
  args: {
    ...changeIdArg,
    itemId: v.id("items"),
    completed: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) =>
    await applyOnce(ctx, args.changeId, async () => {
      const item = await getItemForMember(ctx, args.itemId, ctx.user);
      if (args.completed === item.completed) {
        return null;
      }
      let completedAt: number | undefined;
      if (args.completed) {
        const latest = await ctx.db
          .query("items")
          .withIndex(
            "by_groupId_and_listId_and_completed_and_completedAt",
            (q) =>
              q
                .eq("groupId", item.groupId)
                .eq("listId", item.listId)
                .eq("completed", true),
          )
          .order("desc")
          .first();
        const now = Date.now();
        completedAt =
          latest?.completedAt !== undefined
            ? Math.max(now, latest.completedAt + 1)
            : now;
      }
      await ctx.db.patch("items", args.itemId, {
        completed: args.completed,
        completedAt,
      });
      return null;
    }),
});

/**
 * Moves an item to do just before another one, or to the end of its target
 * store (or unstored list) when `beforeItemId` is null. Naming the neighbor
 * rather than an index keeps the move right when someone else changes the list
 * meanwhile.
 */
export const move = authedMutation({
  args: {
    ...changeIdArg,
    itemId: v.id("items"),
    beforeItemId: v.union(v.id("items"), v.null()),
    storeId: v.optional(v.union(v.id("stores"), v.null())),
  },
  returns: v.null(),
  handler: async (ctx, args) =>
    await applyOnce(ctx, args.changeId, async () => {
      const item = await getItemForMember(ctx, args.itemId, ctx.user);
      await enforceRateLimit(ctx, "write", ctx.user._id);
      if (item.completed) {
        throw appError("DONE_ITEM_MOVED", "A done item does not move.");
      }

      let beforeItemId = args.beforeItemId;
      let before: Doc<"items"> | null = null;
      if (beforeItemId !== null && beforeItemId !== args.itemId) {
        before = await ctx.db.get("items", beforeItemId);
        if (
          args.changeId !== undefined &&
          (!before || !isSameList(before, item) || before.completed)
        ) {
          // The neighbor left the list before this move arrived (OFF-003).
          beforeItemId = null;
          before = null;
        }
      }
      if (beforeItemId !== null && beforeItemId !== args.itemId) {
        if (!before || !isSameList(before, item)) {
          throw appError("ITEM_NOT_FOUND", "Item not found.");
        }
        if (before.completed) {
          throw appError("DONE_ITEM_MOVED", "A done item does not move.");
        }
      }

      let targetStoreId: Id<"stores"> | undefined;
      if (args.storeId === null) {
        targetStoreId = undefined;
      } else if (args.storeId !== undefined) {
        const store = await ctx.db.get("stores", args.storeId);
        if (!store || !isSameList(store, item)) {
          throw appError("STORE_NOT_FOUND", "Store not found.");
        }
        targetStoreId = store._id;
      } else {
        targetStoreId = before ? before.storeId : item.storeId;
      }

      if (beforeItemId === args.itemId && targetStoreId === item.storeId) {
        return null;
      }

      const others = (await activeItems(ctx, item)).filter(
        (i) => i._id !== item._id && i.storeId === targetStoreId,
      );
      const foundIndex =
        beforeItemId === null
          ? others.length
          : others.findIndex((i) => i._id === beforeItemId);
      const index = foundIndex === -1 ? others.length : foundIndex;
      const previous = others[index - 1] as Doc<"items"> | undefined;
      const next = others[index] as Doc<"items"> | undefined;
      const ordered = [...others.slice(0, index), item, ...others.slice(index)];

      // Usually one write: the item takes a place between its new neighbors.
      const order = orderBetween(previous, next);
      if (order !== undefined) {
        await ctx.db.patch("items", item._id, {
          order,
          storeId: targetStoreId,
        });
      }

      // No room left between them, or items without a place: number them all.
      if (order === undefined) {
        for (const [place, i] of ordered.entries()) {
          if (i._id === item._id) {
            await ctx.db.patch("items", i._id, {
              order: place,
              storeId: targetStoreId,
            });
          } else if (i.order !== place) {
            await ctx.db.patch("items", i._id, { order: place });
          }
        }
      }

      await recordManualOrder(ctx, item, ordered, index, targetStoreId);
      return null;
    }),
});

export const remove = authedMutation({
  args: {
    ...changeIdArg,
    itemId: v.id("items"),
  },
  returns: v.null(),
  handler: async (ctx, args) =>
    await applyOnce(ctx, args.changeId, async () => {
      await getItemForMember(ctx, args.itemId, ctx.user);
      await ctx.db.delete("items", args.itemId);
      return null;
    }),
});

/**
 * Deletes up to one batch of completed items and reports whether more
 * remain, so the client can call it again.
 */
export const clearCompleted = authedMutation({
  args: { groupId: v.id("groups"), ...listIdArg },
  returns: v.object({ hasMore: v.boolean() }),
  handler: async (ctx, args) => {
    await requireList(ctx, args.groupId, args.listId, ctx.user);
    const batch = await ctx.db
      .query("items")
      .withIndex("by_groupId_and_listId_and_completed_and_order", (q) =>
        q
          .eq("groupId", args.groupId)
          .eq("listId", args.listId)
          .eq("completed", true),
      )
      .take(MAX_COMPLETED_SHOWN + 1);
    const toDelete = batch.slice(0, MAX_COMPLETED_SHOWN);
    for (const item of toDelete) {
      await ctx.db.delete("items", item._id);
    }
    return { hasMore: batch.length > MAX_COMPLETED_SHOWN };
  },
});
