import { describe, expect, inject, test, vi } from "vitest";
import { api } from "./_generated/api";
import { STORE_EMOJI_CATEGORIES, filterPlaceEmojis } from "./lib/placeEmoji";
import { createUser, setup } from "./test.setup";

const errorCode = (code: string) =>
  expect.objectContaining({ data: expect.objectContaining({ code }) });

describe("stores", () => {
  test("members can create, rename, delete stores and move items between them @MAG-001 @MAG-004", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana", "admin");
    const bob = await createUser(t, "Bob", "user");
    const outsider = await createUser(t, "Eve", "user");

    const groupId = await ana.as.mutation(api.groups.create, {
      name: "Famille",
    });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await bob.as.mutation(api.invitations.accept, { token });

    // Non-members cannot read or mutate stores.
    await expect(
      outsider.as.query(api.stores.list, { groupId }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));
    await expect(
      outsider.as.mutation(api.stores.create, { groupId, name: "Carrefour" }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));

    // Create two stores and verify order.
    const carrefourId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Carrefour",
    });
    const boulangerieId = await bob.as.mutation(api.stores.create, {
      groupId,
      name: "Boulangerie",
    });

    const initial = await bob.as.query(api.stores.list, { groupId });
    expect(initial.map((s) => s.name)).toEqual(["Carrefour", "Boulangerie"]);

    // Non-members cannot rename, reorder, or delete stores.
    await expect(
      outsider.as.mutation(api.stores.rename, {
        storeId: carrefourId,
        name: "Hack",
      }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));
    await expect(
      outsider.as.mutation(api.stores.reorder, {
        groupId,
        storeIds: [boulangerieId, carrefourId],
      }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));
    await expect(
      outsider.as.mutation(api.stores.remove, { storeId: carrefourId }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));

    // Rename a store.
    await bob.as.mutation(api.stores.rename, {
      storeId: carrefourId,
      name: "Biocoop",
    });
    const renamed = await ana.as.query(api.stores.list, { groupId });
    expect(renamed.map((s) => s.name)).toEqual(["Biocoop", "Boulangerie"]);

    // Add items and move them into stores, then back out.
    const baguetteId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Baguette",
    });
    const laitId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Lait",
    });

    await bob.as.mutation(api.items.move, {
      itemId: baguetteId,
      beforeItemId: null,
      storeId: boulangerieId,
    });
    await bob.as.mutation(api.items.move, {
      itemId: laitId,
      beforeItemId: null,
      storeId: carrefourId,
    });

    const afterMove = await ana.as.query(api.items.list, { groupId });
    expect(afterMove.active.find((i) => i._id === baguetteId)?.storeId).toBe(
      boulangerieId,
    );
    expect(afterMove.active.find((i) => i._id === laitId)?.storeId).toBe(
      carrefourId,
    );

    // A done item cannot be moved into a store.
    await ana.as.mutation(api.items.setCompleted, {
      itemId: baguetteId,
      completed: true,
    });
    await expect(
      ana.as.mutation(api.items.move, {
        itemId: baguetteId,
        beforeItemId: null,
        storeId: carrefourId,
      }),
    ).rejects.toMatchObject(errorCode("CONFLICT"));
    await ana.as.mutation(api.items.setCompleted, {
      itemId: baguetteId,
      completed: false,
    });

    // Move baguette back to unstored; empty store remains known.
    await ana.as.mutation(api.items.move, {
      itemId: baguetteId,
      beforeItemId: null,
      storeId: null,
    });
    const afterUnstore = await ana.as.query(api.items.list, { groupId });
    expect(
      afterUnstore.active.find((i) => i._id === baguetteId)?.storeId,
    ).toBeUndefined();
    expect(
      (await ana.as.query(api.stores.list, { groupId })).map((s) => s._id),
    ).toContain(boulangerieId);

    // Deleting a store preserves its items as unstored.
    await ana.as.mutation(api.stores.remove, { storeId: carrefourId });
    const afterDelete = await ana.as.query(api.items.list, { groupId });
    expect(afterDelete.active.find((i) => i._id === laitId)).toMatchObject({
      text: "Lait",
    });
    expect(
      afterDelete.active.find((i) => i._id === laitId)?.storeId,
    ).toBeUndefined();
    const remainingStores = await ana.as.query(api.stores.list, { groupId });
    expect(remainingStores.map((s) => s._id)).toEqual([boulangerieId]);
  });

  test("a deleted store can be put back with its items for 10 minutes, once, by members only @MAG-001", async () => {
    vi.useFakeTimers();
    try {
      const t = setup();
      const ana = await createUser(t, "Ana", "admin");
      const outsider = await createUser(t, "Zoe", "user");
      const groupId = await ana.as.mutation(api.groups.create, {
        name: "Maison",
      });
      const storeId = await ana.as.mutation(api.stores.create, {
        groupId,
        name: "Boulangerie",
        emoji: "🥐",
      });
      const otherId = await ana.as.mutation(api.stores.create, {
        groupId,
        name: "Marché",
      });
      const add = (text: string) =>
        ana.as.mutation(api.items.add, { groupId, text, storeId });
      const painId = await add("Pain");
      const oeufsId = await add("Œufs");
      const storeOf = async (id: string) =>
        (await ana.as.query(api.items.list, { groupId })).active.find(
          (i) => i._id === id,
        )?.storeId;

      const removedId = await ana.as.mutation(api.stores.remove, { storeId });
      expect(await storeOf(painId)).toBeUndefined();
      // Moved meanwhile: it stays where it was put.
      await ana.as.mutation(api.items.move, {
        itemId: oeufsId,
        beforeItemId: null,
        storeId: otherId,
      });
      await expect(
        outsider.as.mutation(api.stores.restore, { removedId }),
      ).rejects.toMatchObject(errorCode("NOT_FOUND"));

      const restoredId = await ana.as.mutation(api.stores.restore, {
        removedId,
      });
      expect(
        (await ana.as.query(api.stores.list, { groupId })).map((s) => [
          s.name,
          s.emoji,
        ]),
      ).toEqual([
        ["Boulangerie", "🥐"],
        ["Marché", "🥬"],
      ]);
      expect(await storeOf(painId)).toBe(restoredId);
      expect(await storeOf(oeufsId)).toBe(otherId);
      await expect(
        ana.as.mutation(api.stores.restore, { removedId }),
      ).rejects.toMatchObject(errorCode("NOT_FOUND"));

      // Its name was taken meanwhile.
      const again = await ana.as.mutation(api.stores.remove, {
        storeId: restoredId,
      });
      const takenId = await ana.as.mutation(api.stores.create, {
        groupId,
        name: "boulangerie",
      });
      await expect(
        ana.as.mutation(api.stores.restore, { removedId: again }),
      ).rejects.toMatchObject(errorCode("CONFLICT"));
      await ana.as.mutation(api.stores.remove, { storeId: takenId });

      vi.advanceTimersByTime(10 * 60 * 1000 + 1);
      await t.finishInProgressScheduledFunctions();
      await expect(
        ana.as.mutation(api.stores.restore, { removedId: again }),
      ).rejects.toMatchObject(errorCode("NOT_FOUND"));
    } finally {
      vi.useRealTimers();
    }
  });

  test("stores are distinct from items and never suggested or duplicate-named @MAG-001", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana", "admin");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });

    const laitStoreId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Lait",
    });
    await ana.as.mutation(api.stores.create, { groupId, name: "Marché" });

    // Duplicate store names (ignoring case and accents) are rejected on create and rename.
    await expect(
      ana.as.mutation(api.stores.create, { groupId, name: "  marche " }),
    ).rejects.toMatchObject(errorCode("CONFLICT"));
    await expect(
      ana.as.mutation(api.stores.rename, {
        storeId: laitStoreId,
        name: "MARCHE",
      }),
    ).rejects.toMatchObject(errorCode("CONFLICT"));

    // A store named like an item does not appear in items or hide that item from suggestions.
    const list = await ana.as.query(api.items.list, { groupId });
    expect(list.active).toEqual([]);
    const suggestions = await ana.as.query(api.items.suggestions, {
      groupId,
      query: "lait",
    });
    expect(suggestions.map((s) => s.text)).toContain("Lait");
    const stats = await t.run((ctx) => ctx.db.query("itemStats").collect());
    expect(stats).toEqual([]);
  });

  test("rejects creating more than 50 stores in a group @MAG-001", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana", "admin");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });

    await t.run(async (ctx) => {
      for (let i = 0; i < 50; i++) {
        await ctx.db.insert("stores", {
          groupId,
          name: `Store ${i}`,
          order: i,
          createdBy: ana.userId,
        });
      }
    });

    await expect(
      ana.as.mutation(api.stores.create, { groupId, name: "Overflow" }),
    ).rejects.toMatchObject(errorCode("CONFLICT"));
    // Stores do not count toward the 500 items limit.
    await ana.as.mutation(api.items.add, { groupId, text: "Lait" });
  });

  test("reordering stores keeps their items attached in order @MAG-002", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana", "admin");
    const bob = await createUser(t, "Bob", "user");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await bob.as.mutation(api.invitations.accept, { token });

    const bakeryId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Boulangerie",
    });
    const marketId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Marché",
    });

    await ana.as.mutation(api.items.add, {
      groupId,
      text: "Pain",
      storeId: bakeryId,
    });
    await ana.as.mutation(api.items.add, {
      groupId,
      text: "Pommes",
      storeId: marketId,
    });
    await ana.as.mutation(api.items.add, {
      groupId,
      text: "Poireaux",
      storeId: marketId,
    });

    await ana.as.mutation(api.stores.reorder, {
      groupId,
      storeIds: [marketId, bakeryId],
    });

    const stores = await bob.as.query(api.stores.list, { groupId });
    expect(stores.map((s) => s.name)).toEqual(["Marché", "Boulangerie"]);

    const list = await bob.as.query(api.items.list, { groupId });
    expect(
      list.active.filter((i) => i.storeId === marketId).map((i) => i.text),
    ).toEqual(["Pommes", "Poireaux"]);
    expect(
      list.active.filter((i) => i.storeId === bakeryId).map((i) => i.text),
    ).toEqual(["Pain"]);
  });

  test("remembers an item's store and relative order when re-added @MAG-003", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana", "admin");
    const groupId = await ana.as.mutation(api.groups.create, {
      name: "Famille",
    });

    const boulangerieId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Boulangerie",
    });
    const pharmacieId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Pharmacie",
    });

    const croissantsId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Croissants",
    });
    const baguetteId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Baguette",
    });
    const dolipraneId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Doliprane",
    });

    // Place Croissants and Baguette in Boulangerie, then reorder Baguette before Croissants.
    await ana.as.mutation(api.items.move, {
      itemId: croissantsId,
      beforeItemId: null,
      storeId: boulangerieId,
    });
    await ana.as.mutation(api.items.move, {
      itemId: baguetteId,
      beforeItemId: croissantsId,
      storeId: boulangerieId,
    });
    await ana.as.mutation(api.items.move, {
      itemId: dolipraneId,
      beforeItemId: null,
      storeId: pharmacieId,
    });

    // Remove all three and re-add in reverse order with different casing.
    await ana.as.mutation(api.items.remove, { itemId: croissantsId });
    await ana.as.mutation(api.items.remove, { itemId: baguetteId });
    await ana.as.mutation(api.items.remove, { itemId: dolipraneId });

    await ana.as.mutation(api.items.add, { groupId, text: "croissants" });
    await ana.as.mutation(api.items.add, { groupId, text: "baguette" });
    await ana.as.mutation(api.items.add, { groupId, text: "doliprane" });

    const list = await ana.as.query(api.items.list, { groupId });
    const inBoulangerie = list.active.filter(
      (i) => i.storeId === boulangerieId,
    );
    const inPharmacie = list.active.filter((i) => i.storeId === pharmacieId);
    expect(inBoulangerie.map((i) => i.text)).toEqual([
      "baguette",
      "croissants",
    ]);
    expect(inPharmacie.map((i) => i.text)).toEqual(["doliprane"]);

    // If the remembered store is deleted, re-adding puts the item unstored.
    await ana.as.mutation(api.stores.remove, { storeId: pharmacieId });
    const dolipraneItem = list.active.find((i) => i.text === "doliprane");
    expect(dolipraneItem).toBeDefined();
    await ana.as.mutation(api.items.remove, { itemId: dolipraneItem!._id });
    await ana.as.mutation(api.items.add, { groupId, text: "Doliprane" });

    const afterDelete = await ana.as.query(api.items.list, { groupId });
    const readded = afterDelete.active.find((i) => i.text === "Doliprane");
    expect(readded?.storeId).toBeUndefined();
  });
});

describe("store emojis", () => {
  const emojiCases = inject("specTables")["MAG-005"].map((row) => ({
    name: row["Nom"],
    expected: row["Emoji"],
  }));

  async function setupGroup() {
    const t = setup();
    const ana = await createUser(t, "Ana", "admin");
    const outsider = await createUser(t, "Eve", "user");
    const groupId = await ana.as.mutation(api.groups.create, {
      name: "Famille",
    });
    return { t, ana, outsider, groupId };
  }

  test.for(emojiCases)(
    "a store named $name gets $expected by default @MAG-005",
    async ({ name, expected }) => {
      const { ana, groupId } = await setupGroup();
      await ana.as.mutation(api.stores.create, { groupId, name });
      const [store] = await ana.as.query(api.stores.list, { groupId });
      expect(store).toMatchObject({ name, emoji: expected });
    },
  );

  test("a member chooses the emoji of a new store, then changes it @MAG-005", async () => {
    const { t, ana, outsider, groupId } = await setupGroup();
    const bob = await createUser(t, "Bob", "user");
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await bob.as.mutation(api.invitations.accept, { token });

    const chezGus = await bob.as.mutation(api.stores.create, {
      groupId,
      name: "Chez Gus",
      emoji: "🏠",
    });
    const boulangerie = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Boulangerie",
    });
    const emojis = async () =>
      (await bob.as.query(api.stores.list, { groupId })).map((s) => s.emoji);
    expect(await emojis()).toEqual(["🏠", "🥖"]);

    await bob.as.mutation(api.stores.setEmoji, {
      storeId: boulangerie,
      emoji: "🥐",
    });
    expect(await emojis()).toEqual(["🏠", "🥐"]);

    // Renaming keeps the emoji, even when the new name would suggest another.
    await ana.as.mutation(api.stores.rename, {
      storeId: boulangerie,
      name: "Pharmacie",
    });
    await ana.as.mutation(api.stores.rename, {
      storeId: chezGus,
      name: "Boucherie",
    });
    expect(await emojis()).toEqual(["🏠", "🥐"]);

    await expect(
      outsider.as.mutation(api.stores.setEmoji, {
        storeId: boulangerie,
        emoji: "🥐",
      }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));
    await expect(
      ana.as.mutation(api.stores.setEmoji, {
        storeId: boulangerie,
        emoji: "not an emoji",
      }),
    ).rejects.toMatchObject(errorCode("INVALID_ARGUMENT"));
    await expect(
      ana.as.mutation(api.stores.create, {
        groupId,
        name: "Marché",
        emoji: "abc",
      }),
    ).rejects.toMatchObject(errorCode("INVALID_ARGUMENT"));
  });

  test("a store created before emojis shows the one of its name, and keeps it when renamed @MAG-005", async () => {
    const { t, ana, groupId } = await setupGroup();
    const storeId = await t.run(async (ctx) =>
      ctx.db.insert("stores", {
        groupId,
        name: "Pharmacie",
        order: 0,
        createdBy: ana.userId,
      }),
    );
    const [before] = await ana.as.query(api.stores.list, { groupId });
    expect(before.emoji).toBe("💊");

    await ana.as.mutation(api.stores.rename, { storeId, name: "Boucherie" });
    const [after] = await ana.as.query(api.stores.list, { groupId });
    expect(after).toMatchObject({ name: "Boucherie", emoji: "💊" });
  });

  test("the emojis proposed for a store include its default one @MAG-005", () => {
    const proposed = filterPlaceEmojis("", STORE_EMOJI_CATEGORIES).map(
      (entry) => entry.emoji,
    );
    expect(proposed).toContain("🏪");
    // Searching the way the default one is named finds it too.
    expect(
      filterPlaceEmojis("24h", STORE_EMOJI_CATEGORIES).map((e) => e.emoji),
    ).toEqual(["🏪"]);
  });
});
