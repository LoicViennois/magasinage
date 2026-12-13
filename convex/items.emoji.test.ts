import { describe, expect, inject, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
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
});

async function twoGroups() {
  const t = setup();
  const bob = await createUser(t, "Bob", "user");
  const cleo = await createUser(t, "Cleo", "user");
  const groupA = await bob.as.mutation(api.groups.create, { name: "A" });
  const groupB = await cleo.as.mutation(api.groups.create, { name: "B" });
  return { t, bob, cleo, groupA, groupB };
}

async function joinAsGuest(
  t: ReturnType<typeof setup>,
  owner: Awaited<ReturnType<typeof createUser>>,
  groupId: Id<"groups">,
) {
  const { token } = await owner.as.mutation(api.invitations.create, {
    groupId,
  });
  const gus = await createUser(t, "Gus", "guest");
  await gus.as.mutation(api.invitations.accept, { token });
  return gus;
}

describe("changing an item's emoji for a group", () => {
  test("applies to every item of that name in the group, now and later, and to suggestions @EMJ-005", async () => {
    const { bob, cleo, groupA, groupB } = await twoGroups();
    const name = "Classeur plastique souple";
    const done = await bob.as.mutation(api.items.add, {
      groupId: groupA,
      text: name,
    });
    await bob.as.mutation(api.items.setCompleted, {
      itemId: done,
      completed: true,
    });
    await cleo.as.mutation(api.items.add, { groupId: groupB, text: name });

    await bob.as.mutation(api.emojiCatalog.setEmoji, {
      groupId: groupA,
      label: name,
      emoji: "📁",
    });

    // The suggestions, the done item, and a new one with another case.
    const suggestion = (
      await bob.as.query(api.items.suggestions, {
        groupId: groupA,
        query: "classeur",
      })
    ).find((s) => s.text === name);
    expect(suggestion?.emoji).toBe("📁");
    await bob.as.mutation(api.items.add, {
      groupId: groupA,
      text: name.toUpperCase(),
    });
    const listA = await bob.as.query(api.items.list, { groupId: groupA });
    expect(listA.completed[0]?.emoji).toBe("📁");
    expect(listA.active[0]?.emoji).toBe("📁");

    // Another group keeps the automatic emoji.
    expect(
      (await cleo.as.query(api.items.list, { groupId: groupB })).active[0]
        ?.emoji,
    ).toBe(matchDefaultEmoji(name));
  });

  test("a later choice replaces the earlier one @EMJ-005", async () => {
    const { bob, groupA } = await twoGroups();
    await bob.as.mutation(api.items.add, { groupId: groupA, text: "Lait" });
    for (const emoji of ["🥥", "🐄"]) {
      await bob.as.mutation(api.emojiCatalog.setEmoji, {
        groupId: groupA,
        label: "Lait",
        emoji,
      });
    }
    expect(
      (await bob.as.query(api.items.list, { groupId: groupA })).active[0]
        ?.emoji,
    ).toBe("🐄");
  });

  test("guests and people outside the group cannot change it @EMJ-005", async () => {
    const { t, bob, cleo, groupA } = await twoGroups();
    await bob.as.mutation(api.items.add, { groupId: groupA, text: "Lait" });
    const gus = await joinAsGuest(t, bob, groupA);

    await expect(
      gus.as.mutation(api.emojiCatalog.setEmoji, {
        groupId: groupA,
        label: "Lait",
        emoji: "🥥",
      }),
    ).rejects.toEqual(errorCode("ACCOUNT_REQUIRED"));
    await expect(
      cleo.as.mutation(api.emojiCatalog.setEmoji, {
        groupId: groupA,
        label: "Lait",
        emoji: "🥥",
      }),
    ).rejects.toEqual(errorCode("NOT_FOUND"));
    expect(
      (await bob.as.query(api.items.list, { groupId: groupA })).active[0]
        ?.emoji,
    ).toBe("🥛");
  });
});

describe("the group's catalog", () => {
  test("lists default items and the group's own items once each, with the group's emoji @EMJ-006", async () => {
    const { bob, cleo, groupA, groupB } = await twoGroups();
    const removed = await bob.as.mutation(api.items.add, {
      groupId: groupA,
      text: "Pantalon de travail",
    });
    await bob.as.mutation(api.items.remove, { itemId: removed });
    await bob.as.mutation(api.items.add, { groupId: groupA, text: "laits" });
    await bob.as.mutation(api.emojiCatalog.setEmoji, {
      groupId: groupA,
      label: "Lait",
      emoji: "🥥",
    });
    await bob.as.mutation(api.emojiCatalog.setEmoji, {
      groupId: groupA,
      label: "Parapluie",
      emoji: "☂️",
    });
    await cleo.as.mutation(api.items.add, {
      groupId: groupB,
      text: "Truc de Cleo",
    });

    const catalog = await bob.as.query(api.emojiCatalog.forGroup, {
      groupId: groupA,
    });
    const byKey = new Map(catalog.map((e) => [e.normalizedText, e]));
    expect(byKey.get("lait")).toMatchObject({
      isDefault: true,
      isCustom: true,
      emoji: "🥥",
    });
    expect(byKey.get("laits")).toBeUndefined();
    expect(byKey.get("pain")).toMatchObject({
      isDefault: true,
      isCustom: false,
      emoji: "🍞",
    });
    expect(byKey.get("pantalon de travail")).toMatchObject({
      isDefault: false,
      emoji: "🛒",
    });
    expect(byKey.get("parapluie")).toMatchObject({
      isDefault: false,
      isCustom: true,
      emoji: "☂️",
    });
    expect(byKey.get("truc de cleo")).toBeUndefined();
    expect(new Set(catalog.map((e) => e.normalizedText)).size).toBe(
      catalog.length,
    );
  });

  test("removing a group item forgets it in this group only @EMJ-006", async () => {
    const { bob, cleo, groupA, groupB } = await twoGroups();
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
    }
    await bob.as.mutation(api.emojiCatalog.setEmoji, {
      groupId: groupA,
      label: "Pantalon de travail",
      emoji: "👖",
    });
    const suggested = async (
      user: typeof bob,
      groupId: Id<"groups">,
      query?: string,
    ) =>
      (await user.as.query(api.items.suggestions, { groupId, query })).map(
        (s) => s.text,
      );
    expect(await suggested(bob, groupA)).toContain("Pantalon de travail");

    await bob.as.mutation(api.emojiCatalog.forget, {
      groupId: groupA,
      normalizedText: "pantalon de travail",
    });

    const catalog = await bob.as.query(api.emojiCatalog.forGroup, {
      groupId: groupA,
    });
    expect(
      catalog.some((e) => e.normalizedText === "pantalon de travail"),
    ).toBe(false);
    expect(await suggested(bob, groupA)).not.toContain("Pantalon de travail");
    expect(await suggested(bob, groupA, "pantalon")).not.toContain(
      "Pantalon de travail",
    );
    // The item already on the list stays, with its automatic emoji again.
    expect(
      (await bob.as.query(api.items.list, { groupId: groupA })).completed.map(
        (i) => [i.text, i.emoji],
      ),
    ).toEqual([["Pantalon de travail", "🛒"]]);
    // The other group still remembers it.
    expect(await suggested(cleo, groupB)).toContain("Pantalon de travail");
  });

  test("default items cannot be removed, nor anything by a guest or an outsider @EMJ-006", async () => {
    const { t, bob, cleo, groupA } = await twoGroups();
    await bob.as.mutation(api.items.add, { groupId: groupA, text: "Truc" });
    const gus = await joinAsGuest(t, bob, groupA);

    await expect(
      bob.as.mutation(api.emojiCatalog.forget, {
        groupId: groupA,
        normalizedText: "lait",
      }),
    ).rejects.toEqual(errorCode("CONFLICT"));
    await expect(
      gus.as.mutation(api.emojiCatalog.forget, {
        groupId: groupA,
        normalizedText: "truc",
      }),
    ).rejects.toEqual(errorCode("ACCOUNT_REQUIRED"));
    await expect(
      cleo.as.mutation(api.emojiCatalog.forget, {
        groupId: groupA,
        normalizedText: "truc",
      }),
    ).rejects.toEqual(errorCode("NOT_FOUND"));
    await expect(
      cleo.as.query(api.emojiCatalog.forGroup, { groupId: groupA }),
    ).rejects.toEqual(errorCode("NOT_FOUND"));
    const catalog = await gus.as.query(api.emojiCatalog.forGroup, {
      groupId: groupA,
    });
    expect(catalog.some((e) => e.normalizedText === "truc")).toBe(true);
  });
});
