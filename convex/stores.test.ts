import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { createUser, setup } from "./test.setup";
import type { TestConvex } from "./test.setup";

const errorCode = (code: string) =>
  expect.objectContaining({ data: expect.objectContaining({ code }) });

/** A group shared by Ana (owner) and Bob, with helpers to read its list. */
async function sharedGroup(t: TestConvex) {
  const ana = await createUser(t, "Ana");
  const bob = await createUser(t, "Bob");
  const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
  const { token } = await ana.as.mutation(api.invitations.create, { groupId });
  await bob.as.mutation(api.invitations.accept, { token });
  const rows = async () =>
    (await bob.as.query(api.items.list, { groupId })).active.map((i) =>
      i.kind === "store" ? `[${i.text}]` : i.text,
    );
  const add = (text: string) =>
    ana.as.mutation(api.items.add, { groupId, text });
  // A store is created by filing an item in it (MAG-004): a stand-in item
  // does it, then goes, which leaves an empty store.
  const addStore = async (name: string) => {
    const standIn = await t.run((ctx) =>
      ctx.db.insert("items", {
        groupId,
        text: `__${name}`,
        completed: false,
        createdBy: ana.userId,
        order: 1_000_000,
      }),
    );
    const storeId = await ana.as.mutation(api.items.addStore, {
      groupId,
      name,
      itemId: standIn,
    });
    await t.run((ctx) => ctx.db.delete("items", standIn));
    return storeId;
  };
  const move = (itemId: Id<"items">, beforeItemId: Id<"items"> | null) =>
    ana.as.mutation(api.items.move, { itemId, beforeItemId });
  return { ana, bob, groupId, rows, add, addStore, move };
}

describe("stores in a list", () => {
  test("a member creates a store by filing an item in it, and everyone sees it @MAG-001", async () => {
    const t = setup();
    const { bob, groupId, rows, add } = await sharedGroup(t);
    await add("Lait");
    const bread = await add("Pain");

    const bakery = await bob.as.mutation(api.items.addStore, {
      groupId,
      name: "Boulangerie",
      itemId: bread,
    });
    expect(await rows()).toEqual(["Lait", "[Boulangerie]", "Pain"]);

    const list = await bob.as.query(api.items.list, { groupId });
    expect(list.active.find((i) => i._id === bakery)).toMatchObject({
      kind: "store",
      text: "Boulangerie",
      completed: false,
    });
  });

  test("a store cannot be checked and is never suggested @MAG-001", async () => {
    const t = setup();
    const { ana, groupId, addStore } = await sharedGroup(t);
    const store = await addStore("Lait");
    await expect(
      ana.as.mutation(api.items.setCompleted, {
        itemId: store,
        completed: true,
      }),
    ).rejects.toThrow(errorCode("CONFLICT"));

    // A store named like an item does not hide that item from suggestions.
    const suggestions = await ana.as.query(api.items.suggestions, {
      groupId,
      query: "lait",
    });
    expect(suggestions.map((s) => s.text)).toContain("Lait");
    const stats = await t.run((ctx) => ctx.db.query("itemStats").collect());
    expect(stats).toEqual([]);
  });

  test("a list has at most 20 stores, not counted among the 500 items @MAG-001", async () => {
    const t = setup();
    const { addStore, add } = await sharedGroup(t);
    for (let i = 0; i < 20; i++) {
      await addStore(`Magasin ${i}`);
    }
    await expect(addStore("Un de trop")).rejects.toThrow(errorCode("CONFLICT"));
    // Stores leave room for the 500 items.
    await add("Lait");
  });

  test("two stores of a list cannot share a name @MAG-001", async () => {
    const t = setup();
    const { addStore } = await sharedGroup(t);
    await addStore("Marché");
    await expect(addStore("  marche ")).rejects.toThrow(errorCode("CONFLICT"));
  });

  test("removing a store keeps its items @MAG-001", async () => {
    const t = setup();
    const { ana, rows, add, addStore } = await sharedGroup(t);
    await add("Lait");
    const bakery = await addStore("Boulangerie");
    await add("Pain");
    await ana.as.mutation(api.items.remove, { itemId: bakery });
    expect(await rows()).toEqual(["Lait", "Pain"]);
  });

  test("a non-member cannot add a store @MAG-001", async () => {
    const t = setup();
    const { groupId, add } = await sharedGroup(t);
    const milk = await add("Lait");
    const eve = await createUser(t, "Eve");
    await expect(
      eve.as.mutation(api.items.addStore, {
        groupId,
        name: "Marché",
        itemId: milk,
      }),
    ).rejects.toThrow(errorCode("NOT_FOUND"));
  });

  test("moving a store carries its items along @MAG-002", async () => {
    const t = setup();
    const { rows, add, addStore, move } = await sharedGroup(t);
    await add("Lait");
    const bakery = await addStore("Boulangerie");
    await add("Pain");
    const market = await addStore("Marché");
    await add("Pommes");
    await add("Poireaux");

    await move(market, bakery);
    expect(await rows()).toEqual([
      "Lait",
      "[Marché]",
      "Pommes",
      "Poireaux",
      "[Boulangerie]",
      "Pain",
    ]);

    await move(market, null);
    expect(await rows()).toEqual([
      "Lait",
      "[Boulangerie]",
      "Pain",
      "[Marché]",
      "Pommes",
      "Poireaux",
    ]);
  });

  test("a store only moves before another store, to the top or to the end @MAG-002", async () => {
    const t = setup();
    const { rows, add, addStore, move } = await sharedGroup(t);
    await add("Lait");
    const croissants = await add("Croissants");
    await addStore("Boulangerie");
    const bread = await add("Pain");
    const market = await addStore("Marché");

    // Before an item in the middle of a store, or between the items on top.
    await expect(move(market, bread)).rejects.toThrow(errorCode("CONFLICT"));
    await expect(move(market, croissants)).rejects.toThrow(
      errorCode("CONFLICT"),
    );
    expect(await rows()).toEqual([
      "Lait",
      "Croissants",
      "[Boulangerie]",
      "Pain",
      "[Marché]",
    ]);
  });

  test("a store moved to the top takes its items, then the ones that had no store @MAG-002", async () => {
    const t = setup();
    const { rows, add, addStore, move } = await sharedGroup(t);
    const milk = await add("Lait");
    await add("Piles");
    const bakery = await addStore("Boulangerie");
    await add("Pain");
    await addStore("Marché");

    await move(bakery, milk);
    expect(await rows()).toEqual([
      "[Boulangerie]",
      "Pain",
      "Lait",
      "Piles",
      "[Marché]",
    ]);
  });

  test("a new store moved to the top takes all the items that had no store @MAG-002", async () => {
    const t = setup();
    const { rows, add, addStore, move } = await sharedGroup(t);
    const milk = await add("Lait");
    await add("Piles");
    const biocoop = await addStore("Biocoop");

    await move(biocoop, milk);
    expect(await rows()).toEqual(["[Biocoop]", "Lait", "Piles"]);
  });

  test("an item moved under a store returns to it when added again @MAG-003", async () => {
    const t = setup();
    const { ana, rows, add, addStore, move } = await sharedGroup(t);
    await add("Lait");
    await addStore("Boulangerie");
    const croissants = await add("Croissants");
    const bread = await add("Pain");

    // Pain goes right under the bakery, before the croissants.
    await move(bread, croissants);
    expect(await rows()).toEqual([
      "Lait",
      "[Boulangerie]",
      "Pain",
      "Croissants",
    ]);
    await ana.as.mutation(api.items.remove, { itemId: bread });

    await addStore("Marché");
    await add("pain");
    expect(await rows()).toEqual([
      "Lait",
      "[Boulangerie]",
      "pain",
      "Croissants",
      "[Marché]",
    ]);
  });

  test("an item is filed in a new store in one go @MAG-004", async () => {
    const t = setup();
    const { groupId, rows, add, ana } = await sharedGroup(t);
    await add("Lait");
    const bread = await add("Pain");
    await add("Piles");

    await ana.as.mutation(api.items.addStore, {
      groupId,
      name: "Boulangerie",
      itemId: bread,
    });
    expect(await rows()).toEqual(["Lait", "Piles", "[Boulangerie]", "Pain"]);
  });

  test("only a to-do item of the list can be filed in a new store @MAG-004", async () => {
    const t = setup();
    const { ana, bob, groupId, add, addStore } = await sharedGroup(t);
    const milk = await add("Lait");
    const done = await add("Pain");
    await ana.as.mutation(api.items.setCompleted, {
      itemId: done,
      completed: true,
    });
    const store = await addStore("Marché");
    const otherGroup = await ana.as.mutation(api.groups.create, { name: "H" });
    const foreign = await ana.as.mutation(api.items.add, {
      groupId: otherGroup,
      text: "Riz",
    });

    const file = (itemId: Id<"items">) =>
      ana.as.mutation(api.items.addStore, { groupId, name: "Bio", itemId });
    await expect(file(done)).rejects.toThrow(errorCode("CONFLICT"));
    await expect(file(store)).rejects.toThrow(errorCode("CONFLICT"));
    await expect(file(foreign)).rejects.toThrow(errorCode("NOT_FOUND"));
    await expect(
      bob.as.mutation(api.items.addStore, {
        groupId,
        name: "Bio",
        itemId: milk,
      }),
    ).resolves.toBeDefined();
  });

  test("a store with no item stays in the list data @MAG-004", async () => {
    const t = setup();
    const { ana, groupId, add, rows, addStore, move } = await sharedGroup(t);
    const bakery = await addStore("Boulangerie");
    const bread = await add("Pain");
    await move(bread, null);
    await ana.as.mutation(api.items.remove, { itemId: bread });
    expect(await rows()).toEqual(["[Boulangerie]"]);

    const again = await add("Brioche");
    await ana.as.mutation(api.items.setCompleted, {
      itemId: again,
      completed: true,
    });
    const list = await ana.as.query(api.items.list, { groupId });
    expect(list.active.map((i) => i._id)).toEqual([bakery]);
  });

  test("an item is filed at the end of an empty existing store @MAG-004", async () => {
    const t = setup();
    const { rows, add, addStore, move } = await sharedGroup(t);
    await addStore("Marché");
    const milk = await add("Lait");
    await move(milk, null);
    expect(await rows()).toEqual(["[Marché]", "Lait"]);
  });
});
