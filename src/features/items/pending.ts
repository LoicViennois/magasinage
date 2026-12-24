/**
 * Shows the changes waiting to be sent on top of the last known list and
 * stores (spec OFF-001). Each case does what its mutation does in
 * convex/items.ts or convex/stores.ts, so that nothing moves once it is sent.
 * One exception: what the group remembers of an item's place (ORD-001) is as
 * last read from the server, without what the waiting moves teach it.
 */
import type { FunctionReturnType } from "convex/server";
import type { api } from "#convex/_generated/api";
import type { Doc, Id } from "#convex/_generated/dataModel";
import {
  buildOverrideMap,
  lookupOverrideEmoji,
  resolveDisplayEmoji,
} from "#convex/lib/itemEmoji";
import { orderBetween, rememberedIndex } from "#convex/lib/itemPlacement";
import { normalizeItemName } from "#convex/lib/itemText";
import { guessStoreEmoji } from "#convex/lib/placeEmoji";
import type { Change } from "#/features/offline/changes";

export type ListItem = Doc<"items"> & { emoji: string };
export type StoreEntry = FunctionReturnType<typeof api.stores.list>[number];
export type ItemMemory = FunctionReturnType<typeof api.items.memory>;
export type Lists = { active: Array<ListItem>; completed: Array<ListItem> };

type Ids = Readonly<Record<string, string>>;

/**
 * Translates a local id into the server's, known from the answer to the
 * change that created it, or from the document itself when the answer has
 * not arrived.
 */
function translator(
  docs: ReadonlyArray<{ _id: string; clientId?: string }>,
  ids: Ids,
) {
  const known = new Map(Object.entries(ids));
  for (const doc of docs) {
    if (doc.clientId !== undefined) {
      known.set(doc.clientId, doc._id);
    }
  }
  return {
    exists: (localId: string) => known.has(localId),
    toId: <T extends string>(id: T) => (known.get(id) ?? id) as T,
  };
}

/** List order: items without a saved place first, then by place. */
function byListOrder(a: ListItem, b: ListItem) {
  const placeA = a.order ?? Number.NEGATIVE_INFINITY;
  const placeB = b.order ?? Number.NEGATIVE_INFINITY;
  if (placeA !== placeB) {
    return placeA < placeB ? -1 : 1;
  }
  return a._creationTime - b._creationTime;
}

/** Done order: most recently checked first; legacy items without a timestamp last. */
function byCompletedAt(a: ListItem, b: ListItem) {
  const timeA = a.completedAt ?? Number.NEGATIVE_INFINITY;
  const timeB = b.completedAt ?? Number.NEGATIVE_INFINITY;
  if (timeA !== timeB) {
    return timeA > timeB ? -1 : 1;
  }
  return b._creationTime - a._creationTime;
}

/**
 * Whether a change can show on a list: what is added to, or reordered on,
 * another one does not. The others name an item or a store, which is on a
 * single list.
 */
export function isAboutList(change: Change, listId: Id<"lists"> | undefined) {
  switch (change.name) {
    case "items.add":
    case "stores.create":
    case "stores.reorder":
      return change.args.listId === listId;
    default:
      return true;
  }
}

export function applyStoreChanges(
  stores: Array<StoreEntry>,
  changes: ReadonlyArray<Change>,
  ids: Ids,
): Array<StoreEntry> {
  const { exists, toId } = translator(stores, ids);
  let result = stores;
  for (const change of changes) {
    switch (change.name) {
      case "stores.create": {
        if (exists(change.id)) {
          break;
        }
        const name = change.args.name.trim();
        result = [
          ...result,
          {
            _id: change.id as Id<"stores">,
            _creationTime: change.at,
            groupId: change.args.groupId,
            listId: change.args.listId,
            name,
            emoji: change.args.emoji ?? guessStoreEmoji(name),
            order:
              Math.floor(
                result.reduce((max, s) => Math.max(max, s.order), -1),
              ) + 1,
            createdBy: change.userId as Id<"users">,
            clientId: change.id,
          },
        ];
        break;
      }
      case "stores.rename": {
        const { storeId, name } = change.args;
        result = result.map((s) =>
          s._id === toId(storeId) ? { ...s, name: name.trim() } : s,
        );
        break;
      }
      case "stores.setEmoji": {
        const { storeId, emoji } = change.args;
        result = result.map((s) =>
          s._id === toId(storeId) ? { ...s, emoji } : s,
        );
        break;
      }
      case "stores.reorder": {
        const wanted = change.args.storeIds.map(toId);
        const chosen = wanted.flatMap(
          (id) => result.find((s) => s._id === id) ?? [],
        );
        const others = result.filter((s) => !wanted.includes(s._id));
        result = [...chosen, ...others].map((s, order) => ({ ...s, order }));
        break;
      }
      default:
    }
  }
  return result;
}

/**
 * The emojis the group chose, as they will be once the changes are sent. An
 * emoji belongs to a name: it applies to all its items (EMJ-005).
 */
function groupEmojis(memory: ItemMemory | undefined) {
  let rows = memory?.emojis ?? [];
  let map = buildOverrideMap(rows);
  return {
    of: (text: string) => resolveDisplayEmoji(text, map),
    /** Returns whether a name takes its emoji from this choice. */
    choose(label: string, emoji: string) {
      const row = { normalizedText: normalizeItemName(label), emoji };
      rows = [
        ...rows.filter((r) => r.normalizedText !== row.normalizedText),
        row,
        // As the server lists them: the first of two close names wins.
      ].sort((a, b) => (a.normalizedText < b.normalizedText ? -1 : 1));
      map = buildOverrideMap(rows);
      const chosen = buildOverrideMap([row]);
      return (text: string) => lookupOverrideEmoji(text, chosen) !== undefined;
    },
  };
}

/** The suggestions with the emojis just chosen, sent or not. */
export function applySuggestionChanges<
  T extends { text: string; emoji: string },
>(
  suggestions: ReadonlyArray<T>,
  changes: ReadonlyArray<Change>,
  memory: ItemMemory | undefined,
): Array<T> {
  const emojis = groupEmojis(memory);
  let result = [...suggestions];
  for (const change of changes) {
    if (change.name === "items.setEmoji") {
      const concerns = emojis.choose(change.args.label, change.args.emoji);
      result = result.map((s) =>
        concerns(s.text) ? { ...s, emoji: emojis.of(s.text) } : s,
      );
    }
  }
  return result;
}

export function applyItemChanges(
  lists: Lists,
  changes: ReadonlyArray<Change>,
  ids: Ids,
  {
    stores,
    memory,
  }: { stores: ReadonlyArray<StoreEntry>; memory: ItemMemory | undefined },
): Lists {
  if (!changes.some((change) => change.name.startsWith("items."))) {
    return lists;
  }
  const { exists, toId } = translator(
    [...lists.active, ...lists.completed, ...stores],
    ids,
  );
  const storeIds = new Set<string>(stores.map((s) => s._id));
  const emojis = groupEmojis(memory);
  const places = new Map(
    memory?.places.map((place) => [place.normalizedText, place]),
  );
  let all = [...lists.active, ...lists.completed];

  const toDoIn = (storeId: Id<"stores"> | undefined, except?: string) =>
    all
      .filter((i) => !i.completed && i.storeId === storeId && i._id !== except)
      .sort(byListOrder);
  /** Renumbers `items`, leaving a free place at `index`. */
  const makeRoom = (items: Array<ListItem>, index: number) => {
    const renumbered = new Map(
      items.map((i, at) => [i._id, at < index ? at : at + 1]),
    );
    all = all.map((i) => {
      const order = renumbered.get(i._id);
      return order === undefined ? i : { ...i, order };
    });
    return index;
  };

  for (const change of changes) {
    switch (change.name) {
      case "items.add": {
        if (exists(change.id)) {
          break;
        }
        const text = change.args.text.trim();
        const place = places.get(normalizeItemName(text));
        const wanted = change.args.storeId ?? place?.storeId;
        const storeId =
          wanted !== undefined && storeIds.has(toId(wanted))
            ? toId(wanted)
            : undefined;
        const neighbors = toDoIn(storeId);
        const index = rememberedIndex(
          place?.rank,
          neighbors.map((i) => places.get(normalizeItemName(i.text))?.rank),
        );
        const order =
          index >= neighbors.length
            ? Math.floor(
                all.reduce((max, i) => Math.max(max, i.order ?? -1), -1),
              ) + 1
            : (orderBetween(neighbors[index - 1], neighbors[index]) ??
              makeRoom(neighbors, index));
        all.push({
          _id: change.id as Id<"items">,
          _creationTime: change.at,
          groupId: change.args.groupId,
          listId: change.args.listId,
          text,
          completed: false,
          createdBy: change.userId as Id<"users">,
          order,
          emoji: emojis.of(text),
          storeId,
          clientId: change.id,
        });
        break;
      }
      case "items.rename": {
        const text = change.args.text.trim();
        const itemId = toId(change.args.itemId);
        all = all.map((i) =>
          i._id === itemId && i.text !== text
            ? { ...i, text, emoji: emojis.of(text) }
            : i,
        );
        break;
      }
      case "items.setEmoji": {
        const concerns = emojis.choose(change.args.label, change.args.emoji);
        all = all.map((i) =>
          concerns(i.text) ? { ...i, emoji: emojis.of(i.text) } : i,
        );
        break;
      }
      case "items.setCompleted": {
        const { completed } = change.args;
        const itemId = toId(change.args.itemId);
        const latest = all.reduce(
          (max, i) => Math.max(max, i.completedAt ?? 0),
          0,
        );
        all = all.map((i) =>
          i._id === itemId && i.completed !== completed
            ? {
                ...i,
                completed,
                completedAt: completed
                  ? Math.max(change.at, latest + 1)
                  : undefined,
              }
            : i,
        );
        break;
      }
      case "items.move": {
        const itemId = toId(change.args.itemId);
        const item = all.find((i) => i._id === itemId);
        if (!item || item.completed) {
          break;
        }
        const beforeId =
          change.args.beforeItemId && toId(change.args.beforeItemId);
        const before = all.find((i) => i._id === beforeId && !i.completed);
        const wanted = change.args.storeId;
        const storeId =
          wanted === null
            ? undefined
            : wanted !== undefined
              ? toId(wanted)
              : (before ?? item).storeId;
        const others = toDoIn(storeId, itemId);
        const found = others.findIndex((i) => i._id === beforeId);
        const index = found === -1 ? others.length : found;
        const order =
          orderBetween(others[index - 1], others[index]) ??
          makeRoom(others, index);
        all = all.map((i) => (i._id === itemId ? { ...i, order, storeId } : i));
        break;
      }
      case "items.remove": {
        const itemId = toId(change.args.itemId);
        all = all.filter((i) => i._id !== itemId);
        break;
      }
      default:
    }
  }
  return {
    active: all.filter((i) => !i.completed).sort(byListOrder),
    completed: all.filter((i) => i.completed).sort(byCompletedAt),
  };
}
