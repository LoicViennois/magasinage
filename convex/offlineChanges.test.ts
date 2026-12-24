import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import { APPLIED_CHANGE_RETENTION_MS } from "./appliedChanges";
import { createUser, setup } from "./test.setup";
import type { TestConvex } from "./test.setup";

/** Two members of a group. */
async function newGroup() {
  const t = setup();
  const ana = await createUser(t, "Ana");
  const gus = await createUser(t, "Gus");
  const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
  await t.run(async (ctx) => {
    await ctx.db.insert("memberships", {
      groupId,
      userId: gus.userId,
      role: "member",
    });
  });
  const list = () => ana.as.query(api.items.list, { groupId });
  const expenses = async () =>
    (
      await ana.as.query(api.expenses.list, {
        groupId,
        paginationOpts: { numItems: 50, cursor: null },
      })
    ).page;
  const overview = () => ana.as.query(api.expenses.overview, { groupId });
  return { t, ana, gus, groupId, list, expenses, overview };
}

const countApplied = (t: TestConvex) =>
  t.run(async (ctx) => (await ctx.db.query("appliedChanges").take(100)).length);

describe("a change sent twice", () => {
  test("adds an expense once, and counts it once in the balances @OFF-002", async () => {
    const { ana, groupId, expenses, overview } = await newGroup();
    const args = {
      groupId,
      label: "Pharmacie",
      amountMinor: 1250,
      changeId: "local-a",
    };

    const first = await ana.as.mutation(api.expenses.add, args);
    const second = await ana.as.mutation(api.expenses.add, args);

    expect(second).toBe(first);
    expect(await expenses()).toHaveLength(1);
    expect((await overview()).totalExpensesMinor).toBe(1250);
  });

  test("adds an item once, even when a member removed it in between @OFF-002", async () => {
    const { ana, gus, groupId, list } = await newGroup();
    const args = { groupId, text: "Lait", changeId: "local-a" };

    const itemId = await ana.as.mutation(api.items.add, args);
    expect((await list()).active[0].clientId).toBe("local-a");
    await gus.as.mutation(api.items.remove, { itemId });

    expect(await ana.as.mutation(api.items.add, args)).toBe(itemId);
    expect((await list()).active).toEqual([]);
  });

  test("does not undo what a member did since @OFF-002", async () => {
    const { ana, gus, groupId, list } = await newGroup();
    const itemId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Lait",
    });
    const check = { itemId, completed: true, changeId: "local-b" };
    await ana.as.mutation(api.items.setCompleted, check);
    await gus.as.mutation(api.items.setCompleted, { itemId, completed: false });
    await ana.as.mutation(api.items.setCompleted, check);

    expect((await list()).active.map((i) => i.text)).toEqual(["Lait"]);
  });

  test("removes an expense once and names the same removal @OFF-002", async () => {
    const { ana, groupId, expenses, overview } = await newGroup();
    const expenseId = await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Courses",
      amountMinor: 4000,
    });
    const remove = { expenseId, changeId: "local-r" };
    const removedId = await ana.as.mutation(api.expenses.remove, remove);
    expect(await ana.as.mutation(api.expenses.remove, remove)).toBe(removedId);
    expect((await overview()).totalExpensesMinor).toBe(0);

    const restore = { removedId, changeId: "local-s" };
    await ana.as.mutation(api.expenses.restore, restore);
    await ana.as.mutation(api.expenses.restore, restore);
    expect(await expenses()).toHaveLength(1);
    expect((await overview()).totalExpensesMinor).toBe(4000);
  });

  test("is recognized per person: another member's change of the same id applies @OFF-002 @OFF-006", async () => {
    const { ana, gus, groupId, list } = await newGroup();
    await ana.as.mutation(api.items.add, {
      groupId,
      text: "Lait",
      changeId: "local-a",
    });
    await gus.as.mutation(api.items.add, {
      groupId,
      text: "Pain",
      changeId: "local-a",
    });
    expect((await list()).active.map((i) => i.text)).toEqual(["Lait", "Pain"]);
  });

  test("a refused change is not remembered as applied @OFF-002", async () => {
    const { t, ana, groupId } = await newGroup();
    await expect(
      ana.as.mutation(api.items.add, {
        groupId,
        text: " ",
        changeId: "local-a",
      }),
    ).rejects.toMatchObject({ data: { code: "INVALID_ARGUMENT" } });
    expect(await countApplied(t)).toBe(0);
  });

  test("applied changes are forgotten once no device can send them again", async () => {
    const { t, ana, groupId } = await newGroup();
    await ana.as.mutation(api.items.add, {
      groupId,
      text: "Lait",
      changeId: "local-a",
    });
    const now = Date.now();
    await t.mutation(internal.appliedChanges.purge, { now });
    expect(await countApplied(t)).toBe(1);
    await t.mutation(internal.appliedChanges.purge, {
      now: now + APPLIED_CHANGE_RETENTION_MS + 60_000,
    });
    expect(await countApplied(t)).toBe(0);
  });
});

describe("a list change that arrives late", () => {
  test("the last name received wins @OFF-003", async () => {
    const { ana, gus, groupId, list } = await newGroup();
    const itemId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Pansement",
    });
    await gus.as.mutation(api.items.rename, {
      itemId,
      text: "Compresse",
      changeId: "g",
    });
    await ana.as.mutation(api.items.rename, {
      itemId,
      text: "Pansements",
      changeId: "a",
    });
    expect((await list()).active.map((i) => i.text)).toEqual(["Pansements"]);
  });

  test("the last emoji received wins, for an item and for a store @OFF-003", async () => {
    const { ana, gus, groupId, list } = await newGroup();
    await ana.as.mutation(api.items.add, { groupId, text: "Pansement" });
    const storeId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Pharmacie",
    });
    for (const [member, emoji, changeId] of [
      [gus, "🧻", "g"],
      [ana, "🧴", "a"],
      // Sent again, once overtaken: it does not come back.
      [gus, "🧻", "g"],
    ] as const) {
      await member.as.mutation(api.emojiCatalog.setEmoji, {
        groupId,
        label: "Pansement",
        emoji,
        changeId: `item-${changeId}`,
      });
      await member.as.mutation(api.stores.setEmoji, {
        storeId,
        emoji,
        changeId: `store-${changeId}`,
      });
    }
    expect((await list()).active[0].emoji).toBe("🧴");
    const stores = await ana.as.query(api.stores.list, { groupId });
    expect(stores[0].emoji).toBe("🧴");
  });

  test("an item placed before one that is gone or done goes last in its store @OFF-003", async () => {
    const { ana, gus, groupId, list } = await newGroup();
    const add = (text: string) =>
      ana.as.mutation(api.items.add, { groupId, text });
    const [milk, bread, eggs] = [
      await add("Lait"),
      await add("Pain"),
      await add("Œufs"),
    ];
    const storeId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Marché",
    });
    await gus.as.mutation(api.items.remove, { itemId: bread });
    await ana.as.mutation(api.items.move, {
      itemId: milk,
      beforeItemId: bread,
      storeId,
      changeId: "a",
    });
    await gus.as.mutation(api.items.setCompleted, {
      itemId: milk,
      completed: true,
    });
    await ana.as.mutation(api.items.move, {
      itemId: eggs,
      beforeItemId: milk,
      storeId,
      changeId: "b",
    });
    const { active, completed } = await list();
    expect(active.map((i) => [i.text, i.storeId])).toEqual([["Œufs", storeId]]);
    expect(completed.map((i) => [i.text, i.storeId])).toEqual([
      ["Lait", storeId],
    ]);
  });

  test("a store created meanwhile under the same name is used @OFF-003", async () => {
    const { ana, gus, groupId, list } = await newGroup();
    const itemId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Pain",
    });
    const theirs = await gus.as.mutation(api.stores.create, {
      groupId,
      name: "Boulangerie",
    });
    const mine = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "boulangerie",
      changeId: "local-s",
    });
    expect(mine).toBe(theirs);
    await ana.as.mutation(api.items.move, {
      itemId,
      beforeItemId: null,
      storeId: mine,
      changeId: "local-m",
    });
    expect(await ana.as.query(api.stores.list, { groupId })).toHaveLength(1);
    expect((await list()).active[0].storeId).toBe(theirs);
  });

  test("stores are put in the chosen order, whatever was added or removed @OFF-003", async () => {
    const { ana, gus, groupId } = await newGroup();
    const create = (name: string) =>
      ana.as.mutation(api.stores.create, { groupId, name });
    const [a, b, c] = [await create("A"), await create("B"), await create("C")];
    await gus.as.mutation(api.stores.remove, { storeId: b });
    await gus.as.mutation(api.stores.create, { groupId, name: "D" });
    await ana.as.mutation(api.stores.reorder, {
      groupId,
      storeIds: [c, b, a],
      changeId: "local-o",
    });
    const stores = await ana.as.query(api.stores.list, { groupId });
    expect(stores.map((s) => s.name)).toEqual(["C", "A", "D"]);
  });

  test("a person who left the group changes nothing @OFF-005", async () => {
    const { t, ana, gus, groupId, list } = await newGroup();
    const itemId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Lait",
    });
    const expenseId = await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Courses",
      amountMinor: 4000,
    });
    await t.run(async (ctx) => {
      const membership = await ctx.db
        .query("memberships")
        .withIndex("by_userId", (q) => q.eq("userId", gus.userId))
        .unique();
      await ctx.db.delete("memberships", membership!._id);
    });
    const notFound = { data: { code: "NOT_FOUND" } };
    const changeId = "local-x";
    for (const attempt of [
      gus.as.mutation(api.items.add, { groupId, text: "Pain", changeId }),
      gus.as.mutation(api.items.setCompleted, {
        itemId,
        completed: true,
        changeId,
      }),
      gus.as.mutation(api.items.rename, { itemId, text: "Pain", changeId }),
      gus.as.mutation(api.stores.create, { groupId, name: "S", changeId }),
      gus.as.mutation(api.expenses.add, {
        groupId,
        label: "X",
        amountMinor: 1,
        changeId,
      }),
      gus.as.mutation(api.expenses.remove, { expenseId, changeId }),
      gus.as.query(api.items.memory, { groupId }),
    ]) {
      await expect(attempt).rejects.toMatchObject(notFound);
    }
    expect((await list()).active.map((i) => i.text)).toEqual(["Lait"]);
  });
});

describe("an expense changed meanwhile", () => {
  async function withExpense() {
    const group = await newGroup();
    const expenseId = await group.ana.as.mutation(api.expenses.add, {
      groupId: group.groupId,
      label: "Courses",
      amountMinor: 4000,
      changeId: "v1",
    });
    const edit = (
      who: typeof group.ana,
      amountMinor: number,
      changeId: string,
      baseVersion: string | null,
    ) =>
      who.as.mutation(api.expenses.update, {
        expenseId,
        label: "Courses",
        amountMinor,
        paidBy: group.ana.userId,
        splitMode: "equal",
        changeId,
        baseVersion,
      });
    return { ...group, expenseId, edit };
  }
  const conflict = { data: { code: "CHANGED_MEANWHILE" } };

  test("is neither edited nor removed from an older version @OFF-004", async () => {
    const { ana, gus, expenseId, edit, expenses, overview } =
      await withExpense();
    expect((await expenses())[0].version).toBe("v1");
    await edit(gus, 4200, "v2", "v1");

    await expect(edit(ana, 4500, "v3", "v1")).rejects.toMatchObject(conflict);
    await expect(
      ana.as.mutation(api.expenses.remove, {
        expenseId,
        changeId: "v4",
        baseVersion: "v1",
      }),
    ).rejects.toMatchObject(conflict);

    expect((await expenses())[0]).toMatchObject({
      amountMinor: 4200,
      version: "v2",
    });
    expect((await overview()).totalExpensesMinor).toBe(4200);
  });

  test("a removed one stays removed @OFF-004", async () => {
    const { ana, gus, expenseId, edit, expenses } = await withExpense();
    await gus.as.mutation(api.expenses.remove, { expenseId });
    await expect(edit(ana, 4500, "v3", "v1")).rejects.toMatchObject({
      data: { code: "NOT_FOUND" },
    });
    expect(await expenses()).toEqual([]);
  });

  test("several edits of my own follow each other @OFF-004", async () => {
    const { ana, edit, expenses } = await withExpense();
    await edit(ana, 4500, "v2", "v1");
    await edit(ana, 4600, "v3", "v2");
    expect((await expenses())[0].amountMinor).toBe(4600);
  });

  test("an edit from a device that sends no version still marks the expense @OFF-004", async () => {
    const { ana, gus, groupId, expenseId, edit, expenses } =
      await withExpense();
    await gus.as.mutation(api.expenses.update, {
      expenseId,
      label: "Courses",
      amountMinor: 4200,
      paidBy: ana.userId,
      splitMode: "equal",
    });
    await expect(edit(ana, 4500, "v3", "v1")).rejects.toMatchObject(conflict);
    expect(await expenses()).toHaveLength(1);
    expect(groupId).toBeDefined();
  });
});

describe("a reimbursement validated late", () => {
  /** Ana paid 40 € for both: Gus owes Ana 20 €. */
  async function withDebt() {
    const group = await newGroup();
    const { ana, gus, groupId } = group;
    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Courses",
      amountMinor: 4000,
    });
    const settle = (who: typeof ana, changeId: string) =>
      who.as.mutation(api.expenses.settle, {
        groupId,
        fromUserId: gus.userId,
        toUserId: ana.userId,
        amountMinor: 2000,
        changeId,
      });
    const balances = async () =>
      (await group.overview()).balances.map((b) => b.balanceMinor);
    return { ...group, settle, balances };
  }
  const settled = { data: { code: "ALREADY_SETTLED" } };

  test("is refused when another member validated it already @OFF-007", async () => {
    const { ana, gus, settle, balances, expenses } = await withDebt();
    const first = await settle(gus, "g");
    await expect(settle(ana, "a")).rejects.toMatchObject(settled);
    // Sent again, the first one is still accepted.
    expect(await settle(gus, "g")).toBe(first);
    expect(await balances()).toEqual([0, 0]);
    expect(await expenses()).toHaveLength(2);
  });

  test("is refused when the debt went down @OFF-007", async () => {
    const { ana, gus, groupId, settle, balances } = await withDebt();
    await gus.as.mutation(api.expenses.add, {
      groupId,
      label: "Pain",
      amountMinor: 1000,
    });
    await expect(settle(ana, "a")).rejects.toMatchObject(settled);
    expect((await balances()).map(Math.abs)).toEqual([1500, 1500]);
  });

  test("is accepted when the debt went up @OFF-007", async () => {
    const { ana, groupId, settle, balances } = await withDebt();
    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Pain",
      amountMinor: 1000,
    });
    await settle(ana, "a");
    expect((await balances()).map(Math.abs)).toEqual([500, 500]);
  });

  test("keeps the date it was validated on @OFF-001", async () => {
    const { ana, gus, groupId, expenses } = await withDebt();
    const paidAt = Date.now() - 86_400_000;
    await ana.as.mutation(api.expenses.settle, {
      groupId,
      fromUserId: gus.userId,
      toUserId: ana.userId,
      amountMinor: 2000,
      paidAt,
      changeId: "a",
    });
    const entry = (await expenses()).find((e) => e.kind === "settlement");
    expect(entry).toMatchObject({ paidAt, clientId: "a", version: "a" });
  });

  test("is not edited from an older version @OFF-004", async () => {
    const { ana, gus, settle, expenses } = await withDebt();
    const expenseId = await settle(ana, "v1");
    const edit = (who: typeof ana, amountMinor: number, changeId: string) =>
      who.as.mutation(api.expenses.updateSettlement, {
        expenseId,
        fromUserId: gus.userId,
        toUserId: ana.userId,
        amountMinor,
        changeId,
        baseVersion: "v1",
      });
    await edit(gus, 1500, "v2");
    await edit(gus, 1500, "v2");
    await expect(edit(ana, 1000, "v3")).rejects.toMatchObject({
      data: { code: "CHANGED_MEANWHILE" },
    });
    const entry = (await expenses()).find((e) => e.kind === "settlement");
    expect(entry).toMatchObject({ amountMinor: 1500, version: "v2" });
  });
});

test("the group's memory gives the place, store and emoji of a next item @OFF-001", async () => {
  const { ana, groupId } = await newGroup();
  const storeId = await ana.as.mutation(api.stores.create, {
    groupId,
    name: "Marché",
  });
  const itemId = await ana.as.mutation(api.items.add, {
    groupId,
    text: "Poireaux",
  });
  await ana.as.mutation(api.items.move, {
    itemId,
    beforeItemId: null,
    storeId,
  });
  await ana.as.mutation(api.emojiCatalog.setEmoji, {
    groupId,
    label: "Poireaux",
    emoji: "🌿",
  });
  expect(await ana.as.query(api.items.memory, { groupId })).toEqual({
    places: [{ normalizedText: "poireaux", rank: 0, storeId }],
    emojis: [{ normalizedText: "poireaux", emoji: "🌿" }],
  });
});
