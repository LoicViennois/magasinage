import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { createUser, setup } from "./test.setup";

async function newList() {
  const t = setup();
  const ana = await createUser(t, "Ana");
  const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
  const add = (text: string) =>
    ana.as.mutation(api.items.add, { groupId, text });
  const list = () => ana.as.query(api.items.list, { groupId });
  const rename = (itemId: Awaited<ReturnType<typeof add>>, text: string) =>
    ana.as.mutation(api.items.rename, { itemId, text });
  const suggested = async (query: string) =>
    (await ana.as.query(api.items.suggestions, { groupId, query })).map(
      (s) => s.text,
    );
  return { t, ana, groupId, add, list, rename, suggested };
}

describe("renaming an item", () => {
  test("keeps its place, store and state, and its emoji follows the name @ITM-006", async () => {
    const { ana, groupId, add, list, rename } = await newList();
    const storeId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Marché",
    });
    const first = await add("Truc inconnu");
    await add("Pain");
    await ana.as.mutation(api.items.move, {
      itemId: first,
      beforeItemId: null,
      storeId,
    });
    const before = (await list()).active.find((i) => i._id === first);

    await rename(first, "  Lait ");

    const after = (await list()).active.find((i) => i._id === first);
    expect(after).toMatchObject({
      text: "Lait",
      emoji: "🥛",
      storeId,
      order: before?.order,
    });

    await ana.as.mutation(api.items.setCompleted, {
      itemId: first,
      completed: true,
    });
    await rename(first, "Lait soja");
    expect((await list()).completed.map((i) => i.text)).toEqual(["Lait soja"]);
  });

  test("forgets a name added only once, and gives its store to the new one @ITM-006", async () => {
    const { ana, groupId, add, list, rename, suggested } = await newList();
    const storeId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Boulangerie",
    });
    const itemId = await add("Bagete");
    await ana.as.mutation(api.items.move, {
      itemId,
      beforeItemId: null,
      storeId,
    });

    await rename(itemId, "Baguette tradition");
    await ana.as.mutation(api.items.remove, { itemId });

    expect(await suggested("bage")).not.toContain("Bagete");
    expect(await suggested("trad")).toContain("Baguette tradition");
    await add("Baguette tradition");
    expect((await list()).active[0].storeId).toBe(storeId);
  });

  test("keeps proposing a name added several times @ITM-006", async () => {
    const { ana, add, rename, suggested } = await newList();
    const once = await add("Lessive");
    await ana.as.mutation(api.items.remove, { itemId: once });
    const twice = await add("Lessive");

    await rename(twice, "Savon noir");

    expect(await suggested("lessi")).toContain("Lessive");
  });

  test("refuses an empty or too long name @ITM-006", async () => {
    const { add, list, rename } = await newList();
    const itemId = await add("Lait");

    await expect(rename(itemId, "   ")).rejects.toThrow("INVALID_ARGUMENT");
    await expect(rename(itemId, "a".repeat(201))).rejects.toThrow(
      "INVALID_ARGUMENT",
    );
    expect((await list()).active[0].text).toBe("Lait");
  });

  test("is refused to a non-member @ITM-006", async () => {
    const { t, add, list } = await newList();
    const itemId = await add("Lait");
    const eve = await createUser(t, "Eve");

    await expect(
      eve.as.mutation(api.items.rename, { itemId, text: "Vin" }),
    ).rejects.toThrow("NOT_FOUND");
    expect((await list()).active[0].text).toBe("Lait");
  });
});
