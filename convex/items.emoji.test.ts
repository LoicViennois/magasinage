import { describe, expect, inject, test } from "vitest";
import { api } from "./_generated/api";
import { matchDefaultEmoji } from "./lib/itemEmoji";
import { createUser, setup } from "./test.setup";

const errorCode = (code: string) =>
  expect.objectContaining({ data: expect.objectContaining({ code }) });

describe("item emojis", () => {
  const emojiCases = inject("specTables")["EMJ-001"].map((row) => ({
    name: row["Nom"],
    expected: row["Emoji"],
  }));

  test.for(emojiCases)(
    "automatically assigns $expected to $name @EMJ-001",
    async ({ name, expected }) => {
      const t = setup();
      const ana = await createUser(t, "Ana", "admin");
      const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
      await ana.as.mutation(api.items.add, { groupId, text: name });
      const list = await ana.as.query(api.items.list, { groupId });
      expect(list.active[0]).toMatchObject({ text: name, emoji: expected });
    },
  );

  test("supports English grocery names as well @EMJ-001", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana", "admin");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    await ana.as.mutation(api.items.add, { groupId, text: "Eggs" });
    await ana.as.mutation(api.items.add, { groupId, text: "Soy yogourt" });
    await ana.as.mutation(api.items.add, { groupId, text: "Bananas" });
    const list = await ana.as.query(api.items.list, { groupId });
    expect(list.active.map((i) => i.emoji)).toEqual(["🥚", "🥣", "🍌"]);
  });

  test("admin can override a default emoji and remove the override @EMJ-002", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const user = await createUser(t, "Bob", "user");
    const groupId = await user.as.mutation(api.groups.create, { name: "G" });

    await user.as.mutation(api.items.add, { groupId, text: "Lait" });
    expect(
      (await user.as.query(api.items.list, { groupId })).active[0]?.emoji,
    ).toBe("🥛");

    // Admin overrides "Lait" -> 🥥 in the catalog.
    await admin.as.mutation(api.emojiCatalog.setOverride, {
      label: "Lait",
      emoji: "🥥",
    });

    const catalog = await admin.as.query(api.emojiCatalog.get, {});
    expect(catalog.overrides).toMatchObject([
      {
        normalizedText: "lait",
        label: "Lait",
        emoji: "🥥",
        defaultEmoji: "🥛",
      },
    ]);

    // Existing and newly added items immediately reflect the override across groups.
    expect(
      (await user.as.query(api.items.list, { groupId })).active[0]?.emoji,
    ).toBe("🥥");
    const group2 = await admin.as.mutation(api.groups.create, { name: "G2" });
    await admin.as.mutation(api.items.add, { groupId: group2, text: "lait" });
    expect(
      (await admin.as.query(api.items.list, { groupId: group2 })).active[0]
        ?.emoji,
    ).toBe("🥥");

    // Removing the override restores the default emoji.
    await admin.as.mutation(api.emojiCatalog.removeOverride, {
      normalizedText: "lait",
    });
    expect(
      (await user.as.query(api.items.list, { groupId })).active[0]?.emoji,
    ).toBe("🥛");
    expect((await admin.as.query(api.emojiCatalog.get, {})).overrides).toEqual(
      [],
    );
  });

  test("unknown user items appear in pending and move to custom emojis once assigned @EMJ-002", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const user = await createUser(t, "Bob", "user");
    const groupId = await user.as.mutation(api.groups.create, { name: "G" });

    await user.as.mutation(api.items.add, { groupId, text: "Truc inconnu" });
    await user.as.mutation(api.items.add, { groupId, text: "truc inconnu" });
    await user.as.mutation(api.items.add, { groupId, text: "Machin bizarre" });
    await user.as.mutation(api.items.add, { groupId, text: "Lait" });

    // Only items without a default emoji appear in pending, deduplicated by normalized text.
    const before = await admin.as.query(api.emojiCatalog.get, {});
    expect(before.pending).toHaveLength(2);
    expect(before.pending).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          normalizedText: "truc inconnu",
          label: "Truc inconnu",
          count: 2,
        }),
        expect.objectContaining({
          normalizedText: "machin bizarre",
          label: "Machin bizarre",
          count: 1,
        }),
      ]),
    );
    expect(before.overrides).toEqual([]);

    // Admin can dismiss a pending item without assigning an override.
    await admin.as.mutation(api.emojiCatalog.dismissPending, {
      normalizedText: "machin bizarre",
    });

    // Admin assigns a custom emoji: moves from pending to custom overrides.
    await admin.as.mutation(api.emojiCatalog.setOverride, {
      label: "Truc inconnu",
      emoji: "🎁",
    });

    const after = await admin.as.query(api.emojiCatalog.get, {});
    expect(after.pending).toEqual([]);
    expect(after.overrides).toMatchObject([
      { normalizedText: "truc inconnu", label: "Truc inconnu", emoji: "🎁" },
    ]);

    // Existing and future items get the assigned custom emoji and don't re-enter pending.
    const list = await user.as.query(api.items.list, { groupId });
    expect(list.active.find((i) => i.text === "Truc inconnu")?.emoji).toBe(
      "🎁",
    );
    await user.as.mutation(api.items.add, { groupId, text: "truc inconnu" });
    expect((await admin.as.query(api.emojiCatalog.get, {})).pending).toEqual(
      [],
    );
  });

  test("singular and plural variants matching a custom override do not enter pending @EMJ-002", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const user = await createUser(t, "Bob", "user");
    const groupId = await user.as.mutation(api.groups.create, { name: "G" });

    // Plural added first, then assigned a custom emoji.
    await user.as.mutation(api.items.add, { groupId, text: "lunettes" });
    await admin.as.mutation(api.emojiCatalog.setOverride, {
      label: "lunettes",
      emoji: "🕶️",
    });

    // Adding the singular variant picks up the same override and stays out of pending.
    await user.as.mutation(api.items.add, { groupId, text: "lunette" });
    const list = await user.as.query(api.items.list, { groupId });
    expect(list.active.find((i) => i.text === "lunette")?.emoji).toBe("🕶️");
    expect((await admin.as.query(api.emojiCatalog.get, {})).pending).toEqual(
      [],
    );

    // Reverse: singular assigned first, plural added afterwards stays out of pending too.
    await user.as.mutation(api.items.add, { groupId, text: "parapluie" });
    await admin.as.mutation(api.emojiCatalog.setOverride, {
      label: "parapluie",
      emoji: "☂️",
    });
    await user.as.mutation(api.items.add, { groupId, text: "parapluies" });
    const list2 = await user.as.query(api.items.list, { groupId });
    expect(list2.active.find((i) => i.text === "parapluies")?.emoji).toBe("☂️");
    expect((await admin.as.query(api.emojiCatalog.get, {})).pending).toEqual(
      [],
    );

    // Both singular and plural pending before assignment: assigning one clears both.
    await user.as.mutation(api.items.add, { groupId, text: "chaussette" });
    await user.as.mutation(api.items.add, { groupId, text: "chaussettes" });
    await admin.as.mutation(api.emojiCatalog.setOverride, {
      label: "chaussettes",
      emoji: "🧦",
    });
    expect((await admin.as.query(api.emojiCatalog.get, {})).pending).toEqual(
      [],
    );
  });

  test("only the admin can access or modify the emoji catalog @EMJ-002", async () => {
    const t = setup();
    await createUser(t, "Admin", "admin");
    const user = await createUser(t, "Bob", "user");
    const guest = await createUser(t, "Gus", "guest");

    for (const caller of [user, guest]) {
      await expect(caller.as.query(api.emojiCatalog.get, {})).rejects.toEqual(
        errorCode("FORBIDDEN"),
      );
      await expect(
        caller.as.mutation(api.emojiCatalog.setOverride, {
          label: "Lait",
          emoji: "🥥",
        }),
      ).rejects.toEqual(errorCode("FORBIDDEN"));
      await expect(
        caller.as.mutation(api.emojiCatalog.removeOverride, {
          normalizedText: "lait",
        }),
      ).rejects.toEqual(errorCode("FORBIDDEN"));
      await expect(
        caller.as.mutation(api.emojiCatalog.dismissPending, {
          normalizedText: "truc inconnu",
        }),
      ).rejects.toEqual(errorCode("FORBIDDEN"));
    }
  });
});

describe("catalog search over list items", () => {
  const errorCode = (code: string) =>
    expect.objectContaining({ data: expect.objectContaining({ code }) });

  test("admin finds items from every group, deduplicated, and fixes a wrong guess @EMJ-003", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const bob = await createUser(t, "Bob", "user");
    const cleo = await createUser(t, "Cleo", "user");
    const groupA = await bob.as.mutation(api.groups.create, { name: "A" });
    const groupB = await cleo.as.mutation(api.groups.create, { name: "B" });

    const name = "Classeur plastique souple 50 pages";
    await bob.as.mutation(api.items.add, { groupId: groupA, text: name });
    await cleo.as.mutation(api.items.add, {
      groupId: groupB,
      text: name.toUpperCase(),
    });
    await cleo.as.mutation(api.items.add, { groupId: groupB, text: "Lait" });

    const results = await admin.as.query(api.emojiCatalog.searchListItems, {
      search: "classeur",
    });
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      normalizedText: "classeur plastique souple 50 pages",
      emoji: matchDefaultEmoji(name),
      isCustom: false,
    });

    // Done items stay searchable.
    const list = await bob.as.query(api.items.list, { groupId: groupA });
    await bob.as.mutation(api.items.setCompleted, {
      itemId: list.active[0]._id,
      completed: true,
    });
    expect(
      await admin.as.query(api.emojiCatalog.searchListItems, {
        search: "classeur",
      }),
    ).toHaveLength(1);

    await admin.as.mutation(api.emojiCatalog.setOverride, {
      label: results[0].label,
      emoji: "📁",
    });
    const after = await admin.as.query(api.emojiCatalog.searchListItems, {
      search: "classeur",
    });
    expect(after[0]).toMatchObject({ emoji: "📁", isCustom: true });
    const listB = await cleo.as.query(api.items.list, { groupId: groupB });
    expect(listB.active.find((i) => i.text === name.toUpperCase())?.emoji).toBe(
      "📁",
    );
  });

  test("an empty search returns nothing and only the admin can search @EMJ-003", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const bob = await createUser(t, "Bob", "user");
    const groupId = await bob.as.mutation(api.groups.create, { name: "G" });
    await bob.as.mutation(api.items.add, { groupId, text: "Classeur" });

    expect(
      await admin.as.query(api.emojiCatalog.searchListItems, { search: "  " }),
    ).toEqual([]);
    await expect(
      bob.as.query(api.emojiCatalog.searchListItems, { search: "classeur" }),
    ).rejects.toThrow(errorCode("FORBIDDEN"));
  });
});

describe("ignoring a pending item", () => {
  test("forgets the item in every group so it is no longer suggested @EMJ-004", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const bob = await createUser(t, "Bob", "user");
    const cleo = await createUser(t, "Cleo", "user");
    const groupA = await bob.as.mutation(api.groups.create, { name: "A" });
    const groupB = await cleo.as.mutation(api.groups.create, { name: "B" });

    for (const [user, groupId] of [
      [bob, groupA],
      [cleo, groupB],
    ] as const) {
      const itemId = await user.as.mutation(api.items.add, {
        groupId,
        text: "Pantalon de travail",
      });
      await user.as.mutation(api.items.setCompleted, {
        itemId,
        completed: true,
      });
      await user.as.mutation(api.items.add, { groupId, text: "Tablier" });
    }
    const suggested = async (user: typeof bob, groupId: typeof groupA) =>
      (await user.as.query(api.items.suggestions, { groupId })).map(
        (s) => s.text,
      );
    expect(await suggested(bob, groupA)).toContain("Pantalon de travail");

    await admin.as.mutation(api.emojiCatalog.dismissPending, {
      normalizedText: "pantalon de travail",
    });

    expect((await admin.as.query(api.emojiCatalog.get, {})).pending).toEqual([
      expect.objectContaining({ normalizedText: "tablier" }),
    ]);
    expect(await suggested(bob, groupA)).not.toContain("Pantalon de travail");
    expect(await suggested(cleo, groupB)).not.toContain("Pantalon de travail");
    expect(
      await bob.as.query(api.items.suggestions, {
        groupId: groupA,
        query: "pantalon",
      }),
    ).toEqual([]);
    // Items already on a list stay there.
    expect(
      (await bob.as.query(api.items.list, { groupId: groupA })).completed.map(
        (i) => i.text,
      ),
    ).toEqual(["Pantalon de travail"]);
  });
});
