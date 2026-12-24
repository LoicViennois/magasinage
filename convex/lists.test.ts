import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { createUser, setup } from "./test.setup";

const refusal = (reason: string) => ({
  data: expect.objectContaining({ reason }),
});

async function family() {
  const t = setup();
  const ana = await createUser(t, "Ana", "admin");
  const gus = await createUser(t, "Gus", "guest");
  const eve = await createUser(t, "Eve", "user");
  const groupId = await ana.as.mutation(api.groups.create, { name: "Famille" });
  const { token } = await ana.as.mutation(api.invitations.create, { groupId });
  await gus.as.mutation(api.invitations.accept, { token });
  const toDo = async (listId?: Id<"lists">) => {
    const { active } = await ana.as.query(api.items.list, { groupId, listId });
    return active.map((item) => item.text);
  };
  return { t, ana, gus, eve, groupId, toDo };
}

describe("secondary lists", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("any member adds one, with a name of its own, and outsiders see nothing @LST-001", async () => {
    const { ana, gus, eve, groupId } = await family();
    expect(await ana.as.query(api.lists.list, { groupId })).toEqual([]);

    await gus.as.mutation(api.lists.create, { groupId, name: " Chez Papy " });
    const lists = await ana.as.query(api.lists.list, { groupId });
    expect(lists.map((l) => l.name)).toEqual(["Chez Papy"]);

    await expect(
      ana.as.mutation(api.lists.create, { groupId, name: "chez pâpy" }),
    ).rejects.toMatchObject(refusal("LIST_NAME_TAKEN"));
    await expect(
      ana.as.mutation(api.lists.create, { groupId, name: "  " }),
    ).rejects.toMatchObject(refusal("TEXT_REQUIRED"));
    await expect(
      ana.as.mutation(api.lists.create, { groupId, name: "a".repeat(81) }),
    ).rejects.toMatchObject(refusal("TEXT_TOO_LONG"));

    const notFound = refusal("GROUP_NOT_FOUND");
    const listId = lists[0]._id;
    await expect(
      eve.as.query(api.lists.list, { groupId }),
    ).rejects.toMatchObject(notFound);
    await expect(
      eve.as.mutation(api.lists.create, { groupId, name: "Eve" }),
    ).rejects.toMatchObject(notFound);
    await expect(
      eve.as.mutation(api.lists.rename, { listId, name: "Eve" }),
    ).rejects.toMatchObject(notFound);
    await expect(
      eve.as.mutation(api.lists.remove, { listId, keepItems: false }),
    ).rejects.toMatchObject(notFound);
    await expect(
      eve.as.query(api.items.list, { groupId, listId }),
    ).rejects.toMatchObject(notFound);
  });

  test("a group has at most 10 of them @LST-001", async () => {
    const { ana, groupId } = await family();
    for (let i = 1; i <= 10; i++) {
      await ana.as.mutation(api.lists.create, { groupId, name: `Liste ${i}` });
    }
    await expect(
      ana.as.mutation(api.lists.create, { groupId, name: "Liste 11" }),
    ).rejects.toMatchObject(refusal("TOO_MANY_LISTS"));
  });

  test("each list has its own items, stores and remembered places @LST-002", async () => {
    const { ana, groupId, toDo } = await family();
    const listId = await ana.as.mutation(api.lists.create, {
      groupId,
      name: "Chez Papy",
    });
    const primeur = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Primeur",
    });
    const apples = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Pommes",
    });
    await ana.as.mutation(api.items.move, {
      itemId: apples,
      beforeItemId: null,
      storeId: primeur,
    });

    // The same store name is free on the other list, and the item does not
    // follow the main list's store.
    const spar = await ana.as.mutation(api.stores.create, {
      groupId,
      listId,
      name: "Primeur",
    });
    const papyApples = await ana.as.mutation(api.items.add, {
      groupId,
      listId,
      text: "Pommes",
    });
    const papy = await ana.as.query(api.items.list, { groupId, listId });
    expect(papy.active.map((i) => [i.text, i.storeId])).toEqual([
      ["Pommes", undefined],
    ]);
    expect(
      (await ana.as.query(api.stores.list, { groupId, listId })).map(
        (s) => s._id,
      ),
    ).toEqual([spar]);
    expect(
      (await ana.as.query(api.stores.list, { groupId })).map((s) => s._id),
    ).toEqual([primeur]);

    // Common items stay suggested while they are to do on another list.
    await ana.as.mutation(api.items.add, { groupId, text: "Poireaux" });
    const texts = async (list?: Id<"lists">) =>
      (
        await ana.as.query(api.items.suggestions, { groupId, listId: list })
      ).map((s) => s.text);
    expect(await texts()).not.toContain("Poireaux");
    expect(await texts(listId)).toContain("Poireaux");

    // An item only goes to a store, or before an item, of its own list.
    await expect(
      ana.as.mutation(api.items.move, {
        itemId: papyApples,
        beforeItemId: null,
        storeId: primeur,
      }),
    ).rejects.toMatchObject(refusal("STORE_NOT_FOUND"));
    await expect(
      ana.as.mutation(api.items.move, {
        itemId: papyApples,
        beforeItemId: apples,
      }),
    ).rejects.toMatchObject(refusal("ITEM_NOT_FOUND"));
    await expect(
      ana.as.mutation(api.items.add, {
        groupId,
        listId,
        text: "Poires",
        storeId: primeur,
      }),
    ).rejects.toMatchObject(refusal("STORE_NOT_FOUND"));

    // Checking and clearing one leaves the other alone.
    await ana.as.mutation(api.items.setCompleted, {
      itemId: papyApples,
      completed: true,
    });
    await ana.as.mutation(api.items.setCompleted, {
      itemId: apples,
      completed: true,
    });
    await ana.as.mutation(api.items.clearCompleted, { groupId, listId });
    expect(await toDo(listId)).toEqual([]);
    const main = await ana.as.query(api.items.list, { groupId });
    expect(main.completed.map((i) => i.text)).toEqual(["Pommes"]);
  });

  test("an expense takes its emoji from the stores of any list @LST-002", async () => {
    const { ana, groupId } = await family();
    const listId = await ana.as.mutation(api.lists.create, {
      groupId,
      name: "Chez Papy",
    });
    await ana.as.mutation(api.stores.create, {
      groupId,
      listId,
      name: "Chez Momo",
      emoji: "🐟",
    });
    const all = await ana.as.query(api.stores.listAll, { groupId });
    expect(all.map((s) => s.name)).toEqual(["Chez Momo"]);
    const labels = await ana.as.query(api.expenses.labelSuggestions, {
      groupId,
    });
    expect(labels).toContainEqual({
      label: "Chez Momo",
      emoji: "🐟",
      reason: "store",
    });
  });

  test("an item forgotten by the catalog loses its place on every list @LST-002 @EMJ-006", async () => {
    const { t, ana, groupId } = await family();
    const listId = await ana.as.mutation(api.lists.create, {
      groupId,
      name: "Chez Papy",
    });
    for (const list of [undefined, listId]) {
      const storeId = await ana.as.mutation(api.stores.create, {
        groupId,
        listId: list,
        name: "Bazar",
      });
      const itemId = await ana.as.mutation(api.items.add, {
        groupId,
        listId: list,
        text: "Pantalon de travail",
      });
      await ana.as.mutation(api.items.move, {
        itemId,
        beforeItemId: null,
        storeId,
      });
    }
    const places = () => t.run((ctx) => ctx.db.query("itemOrders").collect());
    expect(await places()).toHaveLength(2);
    await ana.as.mutation(api.emojiCatalog.forget, {
      groupId,
      normalizedText: "pantalon de travail",
    });
    expect(await places()).toEqual([]);
  });

  test("any member renames one, not to a name already taken @LST-004", async () => {
    const { ana, gus, groupId } = await family();
    const listId = await ana.as.mutation(api.lists.create, {
      groupId,
      name: "Papy",
    });
    await ana.as.mutation(api.lists.create, { groupId, name: "Ski" });
    await expect(
      gus.as.mutation(api.lists.rename, { listId, name: "ski" }),
    ).rejects.toMatchObject(refusal("LIST_NAME_TAKEN"));
    // Its own name, written differently, is free.
    await gus.as.mutation(api.lists.rename, { listId, name: "PAPY" });
    await gus.as.mutation(api.lists.rename, { listId, name: "Chez Papy" });
    const lists = await ana.as.query(api.lists.list, { groupId });
    expect(lists.map((l) => l.name)).toEqual(["Chez Papy", "Ski"]);
  });

  test("deleting one moves its items to do to their usual store of the main list, once each @LST-005", async () => {
    const { t, ana, gus, groupId, toDo } = await family();
    const listId = await ana.as.mutation(api.lists.create, {
      groupId,
      name: "Chez Papy",
    });
    const pharmacy = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Pharmacie",
    });
    const syrup = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Sirop",
    });
    await ana.as.mutation(api.items.move, {
      itemId: syrup,
      beforeItemId: null,
      storeId: pharmacy,
    });
    await ana.as.mutation(api.items.remove, { itemId: syrup });
    await ana.as.mutation(api.items.add, { groupId, text: "Pommes" });

    await ana.as.mutation(api.stores.create, { groupId, listId, name: "Spar" });
    const add = (text: string) =>
      ana.as.mutation(api.items.add, { groupId, listId, text });
    await add("pommes");
    await add("Piles");
    await add("Sirop");
    const done = await add("Pain");
    await ana.as.mutation(api.items.setCompleted, {
      itemId: done,
      completed: true,
    });

    await gus.as.mutation(api.lists.remove, { listId, keepItems: true });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(await ana.as.query(api.lists.list, { groupId })).toEqual([]);
    expect(await toDo()).toEqual(["Pommes", "Piles", "Sirop"]);
    const { active, completed } = await ana.as.query(api.items.list, {
      groupId,
    });
    expect(active.map((i) => i.storeId)).toEqual([
      undefined,
      undefined,
      pharmacy,
    ]);
    expect(completed).toEqual([]);
    // Nothing of the list is left behind.
    const left = await t.run(async (ctx) => [
      ...(await ctx.db.query("items").collect()),
      ...(await ctx.db.query("stores").collect()),
      ...(await ctx.db.query("itemOrders").collect()),
    ]);
    expect(left.filter((doc) => doc.listId !== undefined)).toEqual([]);
  });

  test("deleting one with its items leaves the main list as it was, and refuses late changes @LST-005 @OFF-003", async () => {
    const { t, ana, groupId, toDo } = await family();
    const listId = await ana.as.mutation(api.lists.create, {
      groupId,
      name: "Chez Papy",
    });
    await ana.as.mutation(api.items.add, { groupId, text: "Pommes" });
    await ana.as.mutation(api.items.add, { groupId, listId, text: "Piles" });
    await ana.as.mutation(api.lists.remove, { listId, keepItems: false });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await toDo()).toEqual(["Pommes"]);
    expect(await toDo(listId)).toEqual([]);

    const gone = refusal("LIST_NOT_FOUND");
    await expect(
      ana.as.mutation(api.items.add, {
        changeId: "local-1",
        groupId,
        listId,
        text: "Pain",
      }),
    ).rejects.toMatchObject(gone);
    await expect(
      ana.as.mutation(api.stores.create, {
        changeId: "local-2",
        groupId,
        listId,
        name: "Spar",
      }),
    ).rejects.toMatchObject(gone);
  });

  test("keeping the items is refused when the main list would overflow @LST-005", async () => {
    const { t, ana, groupId, toDo } = await family();
    const listId = await ana.as.mutation(api.lists.create, {
      groupId,
      name: "Chez Papy",
    });
    await ana.as.mutation(api.items.add, { groupId, listId, text: "Piles" });
    await t.run(async (ctx) => {
      for (let order = 0; order < 500; order++) {
        await ctx.db.insert("items", {
          groupId,
          text: `Article ${order}`,
          completed: false,
          createdBy: ana.userId,
          order,
        });
      }
    });
    await expect(
      ana.as.mutation(api.lists.remove, { listId, keepItems: true }),
    ).rejects.toMatchObject(refusal("LIST_FULL"));
    expect(await toDo(listId)).toEqual(["Piles"]);
  });

  test("a list of another group cannot be used @LST-001", async () => {
    const { ana, eve, groupId } = await family();
    const listId = await ana.as.mutation(api.lists.create, {
      groupId,
      name: "Chez Papy",
    });
    await ana.as.mutation(api.items.add, { groupId, listId, text: "Piles" });
    const other = await eve.as.mutation(api.groups.create, { name: "Eve" });
    await expect(
      eve.as.mutation(api.items.add, { groupId: other, listId, text: "Pain" }),
    ).rejects.toMatchObject(refusal("LIST_NOT_FOUND"));
    expect(
      await eve.as.query(api.items.list, { groupId: other, listId }),
    ).toEqual({ active: [], completed: [] });
  });

  test("deleting the group deletes its lists @GRP-006", async () => {
    const { t, ana, groupId } = await family();
    await ana.as.mutation(api.lists.create, { groupId, name: "Chez Papy" });
    await ana.as.mutation(api.groups.remove, { groupId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.run((ctx) => ctx.db.query("lists").collect())).toEqual([]);
  });
});
