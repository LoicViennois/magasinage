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

describe("changing an item's emoji from the list", () => {
  test("a member fixes a wrong guess for every group, and the admin sees it in the catalog @EMJ-005 @EMJ-002", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const bob = await createUser(t, "Bob", "user");
    const cleo = await createUser(t, "Cleo", "user");
    const groupA = await bob.as.mutation(api.groups.create, { name: "A" });
    const groupB = await cleo.as.mutation(api.groups.create, { name: "B" });

    const name = "Classeur plastique souple 50 pages";
    const itemId = await bob.as.mutation(api.items.add, {
      groupId: groupA,
      text: name,
    });
    await cleo.as.mutation(api.items.add, {
      groupId: groupB,
      text: name.toUpperCase(),
    });
    expect(
      (await bob.as.query(api.items.list, { groupId: groupA })).active[0]
        ?.emoji,
    ).toBe(matchDefaultEmoji(name));

    await bob.as.mutation(api.emojiCatalog.setItemEmoji, {
      itemId,
      emoji: "📁",
    });

    expect(
      (await bob.as.query(api.items.list, { groupId: groupA })).active[0]
        ?.emoji,
    ).toBe("📁");
    // Same name in another group, and a future item with that name.
    expect(
      (await cleo.as.query(api.items.list, { groupId: groupB })).active[0]
        ?.emoji,
    ).toBe("📁");
    await bob.as.mutation(api.items.add, { groupId: groupA, text: name });
    expect(
      (await bob.as.query(api.items.list, { groupId: groupA })).active.map(
        (i) => i.emoji,
      ),
    ).toEqual(["📁", "📁"]);

    const catalog = await admin.as.query(api.emojiCatalog.get, {});
    expect(catalog.overrides).toMatchObject([
      { label: name, emoji: "📁", defaultEmoji: matchDefaultEmoji(name) },
    ]);
  });

  test("works for a done item and for the admin, and leaves the pending queue @EMJ-005 @EMJ-002", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const groupId = await admin.as.mutation(api.groups.create, { name: "G" });
    const itemId = await admin.as.mutation(api.items.add, {
      groupId,
      text: "Truc inconnu",
    });
    expect(
      (await admin.as.query(api.emojiCatalog.get, {})).pending,
    ).toHaveLength(1);
    await admin.as.mutation(api.items.setCompleted, {
      itemId,
      completed: true,
    });

    await admin.as.mutation(api.emojiCatalog.setItemEmoji, {
      itemId,
      emoji: "🎁",
    });

    expect(
      (await admin.as.query(api.items.list, { groupId })).completed[0]?.emoji,
    ).toBe("🎁");
    const catalog = await admin.as.query(api.emojiCatalog.get, {});
    expect(catalog.pending).toEqual([]);
    expect(catalog.overrides).toMatchObject([
      { normalizedText: "truc inconnu", emoji: "🎁" },
    ]);
  });

  test("guests and people outside the group cannot change it @EMJ-005", async () => {
    const t = setup();
    const bob = await createUser(t, "Bob", "user");
    const eve = await createUser(t, "Eve", "user");
    const groupId = await bob.as.mutation(api.groups.create, { name: "G" });
    const itemId = await bob.as.mutation(api.items.add, {
      groupId,
      text: "Lait",
    });
    const { token } = await bob.as.mutation(api.invitations.create, {
      groupId,
    });
    const gus = await createUser(t, "Gus", "guest");
    await gus.as.mutation(api.invitations.accept, { token });

    await expect(
      gus.as.mutation(api.emojiCatalog.setItemEmoji, { itemId, emoji: "🥥" }),
    ).rejects.toEqual(errorCode("ACCOUNT_REQUIRED"));
    await expect(
      eve.as.mutation(api.emojiCatalog.setItemEmoji, { itemId, emoji: "🥥" }),
    ).rejects.toEqual(errorCode("NOT_FOUND"));
    expect(
      (await bob.as.query(api.items.list, { groupId })).active[0]?.emoji,
    ).toBe("🥛");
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

describe("forgetting an item that has a custom emoji", () => {
  test("it leaves the custom emojis and the suggestions of every group @EMJ-004", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const bob = await createUser(t, "Bob", "user");
    const groupId = await bob.as.mutation(api.groups.create, { name: "G" });
    const itemId = await bob.as.mutation(api.items.add, {
      groupId,
      text: "Truc inconnu",
    });
    // A member gives it an emoji from the list, so it leaves the pending queue.
    await bob.as.mutation(api.emojiCatalog.setItemEmoji, {
      itemId,
      emoji: "🎁",
    });
    expect((await admin.as.query(api.emojiCatalog.get, {})).pending).toEqual(
      [],
    );
    await bob.as.mutation(api.items.setCompleted, { itemId, completed: true });
    const suggested = async (query?: string) =>
      (await bob.as.query(api.items.suggestions, { groupId, query })).map(
        (s) => s.text,
      );
    expect(await suggested()).toContain("Truc inconnu");
    expect(await suggested("truc")).toContain("Truc inconnu");

    await admin.as.mutation(api.emojiCatalog.forgetItem, {
      normalizedText: "truc inconnu",
    });

    expect((await admin.as.query(api.emojiCatalog.get, {})).overrides).toEqual(
      [],
    );
    expect(await suggested()).not.toContain("Truc inconnu");
    expect(await suggested("truc")).not.toContain("Truc inconnu");
    // The item already on the list stays, with its automatic emoji again.
    expect(
      (await bob.as.query(api.items.list, { groupId })).completed.map((i) => [
        i.text,
        i.emoji,
      ]),
    ).toEqual([["Truc inconnu", "🛒"]]);
  });

  test("only the admin can forget an item @EMJ-004", async () => {
    const t = setup();
    await createUser(t, "Admin", "admin");
    const bob = await createUser(t, "Bob", "user");
    await expect(
      bob.as.mutation(api.emojiCatalog.forgetItem, {
        normalizedText: "truc inconnu",
      }),
    ).rejects.toEqual(errorCode("FORBIDDEN"));
  });
});

describe("removing a custom emoji", () => {
  test("an item with no automatic emoji goes back to pending, one with a default does not @EMJ-002", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const bob = await createUser(t, "Bob", "user");
    const groupId = await bob.as.mutation(api.groups.create, { name: "G" });
    const truc = await bob.as.mutation(api.items.add, {
      groupId,
      text: "Truc inconnu",
    });
    const lait = await bob.as.mutation(api.items.add, {
      groupId,
      text: "Lait",
    });
    await bob.as.mutation(api.emojiCatalog.setItemEmoji, {
      itemId: truc,
      emoji: "🎁",
    });
    await bob.as.mutation(api.emojiCatalog.setItemEmoji, {
      itemId: lait,
      emoji: "🥥",
    });
    expect((await admin.as.query(api.emojiCatalog.get, {})).pending).toEqual(
      [],
    );

    for (const normalizedText of ["truc inconnu", "lait"]) {
      await admin.as.mutation(api.emojiCatalog.removeOverride, {
        normalizedText,
      });
    }

    const catalog = await admin.as.query(api.emojiCatalog.get, {});
    expect(catalog.overrides).toEqual([]);
    expect(catalog.pending).toEqual([
      expect.objectContaining({
        normalizedText: "truc inconnu",
        label: "Truc inconnu",
      }),
    ]);
  });
});

describe("finding a remembered item to forget it", () => {
  test("any suggested item can be found by name and forgotten, whatever its emoji @EMJ-004", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const bob = await createUser(t, "Bob", "user");
    const cleo = await createUser(t, "Cleo", "user");
    const groupA = await bob.as.mutation(api.groups.create, { name: "A" });
    const groupB = await cleo.as.mutation(api.groups.create, { name: "B" });

    // Neither pending nor custom: its emoji is guessed from "souple".
    const itemId = await bob.as.mutation(api.items.add, {
      groupId: groupA,
      text: "Classeur souple",
    });
    await cleo.as.mutation(api.items.add, {
      groupId: groupB,
      text: "CLASSEUR SOUPLE",
    });
    await bob.as.mutation(api.items.remove, { itemId });
    const catalog = await admin.as.query(api.emojiCatalog.get, {});
    expect(catalog.pending).toEqual([]);
    expect(catalog.overrides).toEqual([]);
    const suggested = async (query?: string) =>
      (
        await bob.as.query(api.items.suggestions, {
          groupId: groupA,
          query,
        })
      ).map((s) => s.text);
    expect(await suggested()).toContain("Classeur souple");

    // Found once, although both groups remember it.
    const found = await admin.as.query(api.emojiCatalog.searchHistory, {
      search: "classeur",
    });
    expect(found).toEqual([
      expect.objectContaining({
        normalizedText: "classeur souple",
        emoji: matchDefaultEmoji("Classeur souple"),
      }),
    ]);

    await admin.as.mutation(api.emojiCatalog.forgetItem, {
      normalizedText: found[0].normalizedText,
    });
    expect(await suggested()).not.toContain("Classeur souple");
    expect(
      await admin.as.query(api.emojiCatalog.searchHistory, {
        search: "classeur",
      }),
    ).toEqual([]);
  });

  test("an empty search finds nothing and only the admin can search @EMJ-004", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const bob = await createUser(t, "Bob", "user");
    const groupId = await bob.as.mutation(api.groups.create, { name: "G" });
    await bob.as.mutation(api.items.add, { groupId, text: "Classeur" });

    expect(
      await admin.as.query(api.emojiCatalog.searchHistory, { search: "  " }),
    ).toEqual([]);
    await expect(
      bob.as.query(api.emojiCatalog.searchHistory, { search: "classeur" }),
    ).rejects.toEqual(errorCode("FORBIDDEN"));
  });
});
