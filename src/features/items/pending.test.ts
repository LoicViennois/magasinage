import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { FunctionReference } from "convex/server";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { createUser, setup } from "#convex/test.setup";
import { CHANGES, resolveArgs } from "#/features/offline/changes";
import type {
  Change,
  ChangeArgs,
  ChangeName,
} from "#/features/offline/changes";
import {
  applyItemChanges,
  applyStoreChanges,
  applySuggestionChanges,
  isAboutList,
} from "./pending";
import type { ItemMemory, ListItem, Lists, StoreEntry } from "./pending";

type Saved = { lists: Lists; stores: Array<StoreEntry>; memory: ItemMemory };

// The clock only moves between two sendings, so that the rate limit does not
// refuse a long sequence.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

/** A group, what its page shows, and changes made there without network. */
async function newDevice() {
  const t = setup();
  const ana = await createUser(t, "Ana");
  const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
  const read = async (): Promise<Saved> => ({
    lists: await ana.as.query(api.items.list, { groupId }),
    stores: await ana.as.query(api.stores.list, { groupId }),
    memory: await ana.as.query(api.items.memory, { groupId }),
  });

  let saved = await read();
  let changes: Array<Change> = [];
  let ids: Record<string, string> = {};
  let made = 0;

  const shown = () => {
    const stores = applyStoreChanges(saved.stores, changes, ids);
    const lists = applyItemChanges(saved.lists, changes, ids, {
      stores,
      memory: saved.memory,
    });
    return { stores, lists };
  };
  const make = <TName extends ChangeName>(
    name: TName,
    args: ChangeArgs<TName>,
  ) => {
    const id = `local-${++made}`;
    changes.push({
      id,
      name,
      args,
      userId: ana.userId,
      groupId,
      title: "",
      at: Date.now(),
    } as unknown as Change);
    return id;
  };
  /** Sends the changes; `answered` false: the answers were lost. */
  const send = async (answered = true) => {
    const known = { ...ids };
    for (const change of changes) {
      vi.setSystemTime(Date.now() + 1000);
      const args = resolveArgs(change.args, known);
      const mutation = CHANGES[change.name] as FunctionReference<
        "mutation",
        "public",
        Record<string, unknown>,
        string | null
      >;
      const result = await ana.as.mutation(mutation, {
        ...args,
        changeId: change.id,
      });
      if (result !== null) {
        known[change.id] = result;
      }
    }
    saved = await read();
    if (answered) {
      ids = known;
      changes = [];
    }
  };
  /** The emoji of a suggestion the server last gave with `emoji`. */
  const suggested = (text: string, emoji: string) =>
    applySuggestionChanges([{ text, emoji }], changes, saved.memory)[0].emoji;
  return { groupId, make, send, shown, suggested };
}

/** What a member sees: names, emojis and order, by store. */
function view({ stores, lists }: { stores: Array<StoreEntry>; lists: Lists }) {
  const storeName = (item: ListItem) =>
    stores.find((s) => s._id === item.storeId)?.name ?? null;
  const row = (item: ListItem) => `${item.emoji} ${item.text}`;
  return {
    stores: stores.map((s) => `${s.emoji} ${s.name}`),
    toDo: [null, ...stores.map((s) => s.name)].map((name) => [
      name,
      lists.active.filter((i) => storeName(i) === name).map(row),
    ]),
    done: lists.completed.map(row),
  };
}

/** A repeatable sequence of numbers between 0 and 1. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe("the list without network", () => {
  test("shows a trip to the pharmacy at once @OFF-001", async () => {
    const device = await newDevice();
    const { groupId, make, send, shown } = device;
    make("items.add", { groupId, text: "Pansement" });
    make("items.add", { groupId, text: "Sirop" });
    await send();
    const [bandage, syrup] = shown().lists.active;

    make("items.rename", { itemId: bandage._id, text: "Pansements" });
    make("items.setCompleted", { itemId: syrup._id, completed: true });
    make("items.add", { groupId, text: "Aspirine" });

    const { lists } = shown();
    expect(lists.active.map((i) => i.text)).toEqual(["Pansements", "Aspirine"]);
    expect(lists.completed.map((i) => i.text)).toEqual(["Sirop"]);
  });

  test("an item and a store just added change like the others @OFF-001", async () => {
    const { groupId, make, send, shown } = await newDevice();
    const storeId = make("stores.create", {
      groupId,
      name: "Pharmacie",
    }) as Id<"stores">;
    const itemId = make("items.add", {
      groupId,
      text: "Sirop",
    }) as Id<"items">;
    make("items.move", { itemId, beforeItemId: null, storeId });
    make("items.rename", { itemId, text: "Sirop pour la toux" });
    make("stores.rename", { storeId, name: "Grande pharmacie" });

    const before = view(shown());
    expect(before.toDo[1][0]).toBe("Grande pharmacie");
    expect(before.toDo[1][1]).toHaveLength(1);
    await send();
    expect(view(shown())).toEqual(before);
  });

  test("an item added again gets its store, place and emoji back @OFF-001 @ORD-001 @MAG-003", async () => {
    const { groupId, make, send, shown } = await newDevice();
    const storeId = make("stores.create", {
      groupId,
      name: "Bio",
    }) as Id<"stores">;
    for (const text of ["Lait", "Pain", "Beurre"]) {
      const itemId = make("items.add", { groupId, text }) as Id<"items">;
      make("items.move", { itemId, beforeItemId: null, storeId });
    }
    await send();
    const bread = shown().lists.active.find((i) => i.text === "Pain");
    make("items.remove", { itemId: bread!._id });
    await send();

    make("items.add", { groupId, text: "pain" });
    const before = view(shown());
    expect(shown().lists.active.map((i) => i.text)).toEqual([
      "Lait",
      "pain",
      "Beurre",
    ]);
    await send();
    expect(view(shown())).toEqual(before);
  });

  test("an emoji applies to every item of that name, now and later, and to the suggestions @OFF-001 @EMJ-005", async () => {
    const { groupId, make, send, shown, suggested } = await newDevice();
    make("items.add", { groupId, text: "Pansements" });
    make("items.setEmoji", { groupId, label: "Pansements", emoji: "🧻" });
    make("items.add", { groupId, text: "pansement" });
    make("items.add", { groupId, text: "Lait" });
    const before = shown().lists.active.map((i) => i.emoji);
    expect(before).toEqual(["🧻", "🧻", "🥛"]);
    expect(suggested("Pansement", "🩹")).toBe("🧻");
    expect(suggested("Lait", "🥛")).toBe("🥛");
    await send();
    expect(shown().lists.active.map((i) => i.emoji)).toEqual(before);
  });

  test("a store just added changes emoji @OFF-001 @MAG-005", async () => {
    const { groupId, make, send, shown } = await newDevice();
    const storeId = make("stores.create", {
      groupId,
      name: "Pharmacie",
    }) as Id<"stores">;
    make("stores.setEmoji", { storeId, emoji: "🧴" });
    make("stores.rename", { storeId, name: "Parapharmacie" });
    expect(shown().stores.map((s) => s.emoji)).toEqual(["🧴"]);
    await send();
    expect(shown().stores.map((s) => s.emoji)).toEqual(["🧴"]);
  });

  test("nothing shows twice while the answers are missing @OFF-002", async () => {
    const { groupId, make, send, shown } = await newDevice();
    const storeId = make("stores.create", {
      groupId,
      name: "Bio",
    }) as Id<"stores">;
    const itemId = make("items.add", { groupId, text: "Lait" }) as Id<"items">;
    make("items.move", { itemId, beforeItemId: null, storeId });
    const before = view(shown());
    await send(false);
    expect(view(shown())).toEqual(before);
  });

  test.each(Array.from({ length: 10 }, (_, seed) => seed + 1))(
    "looks the same before and after sending, whatever was done (%i) @OFF-001",
    async (seed) => {
      const random = randomFrom(seed);
      const { groupId, make, send, shown } = await newDevice();
      const pick = <T>(from: ReadonlyArray<T>) =>
        from[Math.floor(random() * from.length)] as T | undefined;
      const names = [
        "Lait",
        "Pain",
        "Riz",
        "Thé",
        "Sel",
        "Œufs",
        "Miel",
        "Pains",
        "Riz noir",
      ];

      for (let round = 0; round < 4; round++) {
        // Where the group remembers an item goes is only learned again from
        // the server: after a move or a new name, only add unknown items.
        let learned = false;
        for (let step = 0; step < 10; step++) {
          const { lists, stores } = shown();
          const all = [...lists.active, ...lists.completed];
          const item = pick(all);
          const active = pick(lists.active);
          const store = pick(stores);
          const listed = new Set(all.map((i) => i.text));
          const free = names.filter((n) => !listed.has(n));
          const action = random();
          if (action < 0.35 || !item) {
            const text = learned ? `Article ${round}${step}` : pick(free);
            if (text) make("items.add", { groupId, text });
          } else if (action < 0.5) {
            make("items.setCompleted", {
              itemId: item._id,
              completed: !item.completed,
            });
          } else if (action < 0.7 && active) {
            const target = pick([null, ...stores.map((s) => s._id)]) ?? null;
            const inTarget = lists.active.filter(
              (i) => (i.storeId ?? null) === target && i._id !== active._id,
            );
            learned = true;
            make("items.move", {
              itemId: active._id,
              beforeItemId: pick([null, ...inTarget.map((i) => i._id)]) ?? null,
              storeId: target,
            });
          } else if (action < 0.78) {
            learned = true;
            const text = pick(free);
            if (text) make("items.rename", { itemId: item._id, text });
          } else if (action < 0.82) {
            make("items.setEmoji", {
              groupId,
              label: item.text,
              emoji: pick(["🧻", "🧴", "🌿"]) ?? "🧻",
            });
          } else if (action < 0.87) {
            make("items.remove", { itemId: item._id });
          } else if (action < 0.93 || !store) {
            make("stores.create", {
              groupId,
              name: `Magasin ${seed}${round}${step}`,
            });
          } else if (random() < 0.3) {
            make("stores.setEmoji", {
              storeId: store._id,
              emoji: pick(["🧻", "🧴", "🌿"]) ?? "🧻",
            });
          } else if (random() < 0.5) {
            make("stores.reorder", {
              groupId,
              storeIds: stores.map((s) => s._id).reverse(),
            });
          } else {
            make("stores.rename", {
              storeId: store._id,
              name: `Marché ${round}${step}`,
            });
          }
        }
        const before = view(shown());
        await send();
        expect(view(shown())).toEqual(before);
      }
    },
  );
});

test("what is added to a list shows on that one only @LST-002 @OFF-001", () => {
  const trip = "trip" as Id<"lists">;
  const change = (name: ChangeName, args: Record<string, unknown>) =>
    ({ name, args }) as unknown as Change;
  const toMain = change("items.add", { text: "Pommes" });
  const toTrip = change("items.add", { text: "Pommes", listId: trip });
  expect([toMain, toTrip].map((c) => isAboutList(c, undefined))).toEqual([
    true,
    false,
  ]);
  expect([toMain, toTrip].map((c) => isAboutList(c, trip))).toEqual([
    false,
    true,
  ]);
  // An item is on a single list, which finds it by its id.
  const check = change("items.setCompleted", { itemId: "a", completed: true });
  expect(isAboutList(check, undefined)).toBe(true);
  expect(isAboutList(check, trip)).toBe(true);
});
