import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { createUser, setup } from "./test.setup";

const errorCode = (code: string) =>
  expect.objectContaining({ data: expect.objectContaining({ code }) });

describe("item suggestions", () => {
  test("suggests common items and excludes items already on the active list @SUG-001", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });

    // A brand-new group receives everyday common grocery suggestions.
    const initial = await ana.as.query(api.items.suggestions, { groupId });
    expect(initial.length).toBeGreaterThan(0);
    expect(initial.some((s) => s.text === "Lait")).toBe(true);

    // Adding "lait" (different case) removes "Lait" from suggestions.
    const laitId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "lait",
    });
    const withLait = await ana.as.query(api.items.suggestions, { groupId });
    expect(withLait.some((s) => s.text.toLowerCase() === "lait")).toBe(false);

    // Once checked off (done), it can be suggested again for the next trip.
    await ana.as.mutation(api.items.setCompleted, {
      itemId: laitId,
      completed: true,
    });
    const afterDone = await ana.as.query(api.items.suggestions, { groupId });
    expect(afterDone.some((s) => s.text.toLowerCase() === "lait")).toBe(true);
  });

  test("prioritizes the group's own frequently bought items over generic staples @SUG-001", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });

    for (let i = 0; i < 3; i++) {
      const id = await ana.as.mutation(api.items.add, {
        groupId,
        text: "Tofu fumé",
      });
      await ana.as.mutation(api.items.remove, { itemId: id });
    }
    const idOnce = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Avocats",
    });
    await ana.as.mutation(api.items.remove, { itemId: idOnce });

    const suggestions = await ana.as.query(api.items.suggestions, { groupId });
    expect(suggestions[0]).toMatchObject({
      text: "Tofu fumé",
      reason: "frequent",
      emoji: "🧆",
    });
    expect(suggestions[1]).toMatchObject({
      text: "Avocats",
      reason: "frequent",
      emoji: "🥑",
    });
  });

  test("typing a prefix enriches suggestions from the default and custom emoji catalog @SUG-001", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const groupId = await admin.as.mutation(api.groups.create, { name: "G" });

    // Typing "ban" suggests "Bananes" without duplicating "Banane".
    const banSuggestions = await admin.as.query(api.items.suggestions, {
      groupId,
      query: "ban",
    });
    expect(banSuggestions[0]).toMatchObject({
      text: "Bananes",
      emoji: "🍌",
    });
    expect(
      banSuggestions.filter((s) => s.text.toLowerCase().startsWith("banane")),
    ).toHaveLength(1);

    // Typing "avoc" finds "Avocat" from the full default catalog even though
    // it is not in the short everyday staples list.
    const avocSuggestions = await admin.as.query(api.items.suggestions, {
      groupId,
      query: "avoc",
    });
    expect(avocSuggestions[0]).toMatchObject({
      text: "Avocat",
      reason: "catalog",
      emoji: "🥑",
    });

    // Items given an emoji in the group's catalog are suggested too.
    await admin.as.mutation(api.emojiCatalog.setEmoji, {
      groupId,
      label: "Lunettes",
      emoji: "🕶️",
    });
    const lunSuggestions = await admin.as.query(api.items.suggestions, {
      groupId,
      query: "lun",
    });
    expect(lunSuggestions[0]).toMatchObject({
      text: "Lunettes",
      reason: "catalog",
      emoji: "🕶️",
    });

    // Adding "Bananes" excludes both "Bananes" and singular "Banane" from "ban" suggestions.
    await admin.as.mutation(api.items.add, { groupId, text: "Bananes" });
    const banAfterAdd = await admin.as.query(api.items.suggestions, {
      groupId,
      query: "ban",
    });
    expect(
      banAfterAdd.some((s) => s.text.toLowerCase().startsWith("banane")),
    ).toBe(false);
  });

  test("proposes items often bought together first when their partner is on the list @SUG-002", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await bob.as.mutation(api.invitations.accept, { token });

    // Buy "Savon" many times alone so it has the highest standalone frequency.
    for (let i = 0; i < 5; i++) {
      const savon = await ana.as.mutation(api.items.add, {
        groupId,
        text: "Savon",
      });
      await ana.as.mutation(api.items.remove, { itemId: savon });
    }

    // Buy "Yaourt soja" and "Œufs" together twice.
    for (let i = 0; i < 2; i++) {
      const yogurt = await ana.as.mutation(api.items.add, {
        groupId,
        text: "Yaourt soja",
      });
      const eggs = await bob.as.mutation(api.items.add, {
        groupId,
        text: "Œufs",
      });
      await ana.as.mutation(api.items.remove, { itemId: yogurt });
      await ana.as.mutation(api.items.remove, { itemId: eggs });
    }

    // With an empty list, "Savon" is the most frequent overall.
    const emptyListSuggestions = await ana.as.query(api.items.suggestions, {
      groupId,
    });
    expect(emptyListSuggestions[0]).toMatchObject({
      text: "Savon",
      reason: "frequent",
    });

    // As soon as "Yaourt soja" is added, "Œufs" jumps to #1 as a paired suggestion,
    // and "Yaourt soja" itself is excluded.
    await ana.as.mutation(api.items.add, { groupId, text: "yaourt soja" });
    const pairedSuggestions = await bob.as.query(api.items.suggestions, {
      groupId,
    });
    expect(pairedSuggestions[0]).toMatchObject({
      text: "Œufs",
      reason: "paired",
      emoji: "🥚",
    });
    expect(
      pairedSuggestions.some((s) => s.text.toLowerCase() === "yaourt soja"),
    ).toBe(false);
  });

  test("suggestions are scoped per group and reject non-members @SUG-001 @SUG-002", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const eve = await createUser(t, "Eve");
    const groupA = await ana.as.mutation(api.groups.create, { name: "A" });
    const groupB = await ana.as.mutation(api.groups.create, { name: "B" });

    await expect(
      eve.as.query(api.items.suggestions, { groupId: groupA }),
    ).rejects.toEqual(errorCode("NOT_FOUND"));

    const yogurt = await ana.as.mutation(api.items.add, {
      groupId: groupA,
      text: "Yaourt soja",
    });
    const eggs = await ana.as.mutation(api.items.add, {
      groupId: groupA,
      text: "Œufs",
    });
    await ana.as.mutation(api.items.remove, { itemId: yogurt });
    await ana.as.mutation(api.items.remove, { itemId: eggs });

    // Group B does not leak Group A's purchase history.
    const suggestionsB = await ana.as.query(api.items.suggestions, {
      groupId: groupB,
    });
    expect(suggestionsB.some((s) => s.text === "Yaourt soja")).toBe(false);
  });

  describe("cleanup on group deletion", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    test("deletes item stats and co-occurrences when the group is deleted @SUG-002 @GRP-006", async () => {
      const t = setup();
      const ana = await createUser(t, "Ana");
      const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
      await ana.as.mutation(api.items.add, { groupId, text: "Yaourt soja" });
      await ana.as.mutation(api.items.add, { groupId, text: "Œufs" });

      await ana.as.mutation(api.groups.remove, { groupId });
      await t.finishAllScheduledFunctions(vi.runAllTimers);

      const leftovers = await t.run(async (ctx) => ({
        itemStats: await ctx.db.query("itemStats").collect(),
        itemCooccurrences: await ctx.db.query("itemCooccurrences").collect(),
      }));
      expect(leftovers).toEqual({ itemStats: [], itemCooccurrences: [] });
    });
  });
});
