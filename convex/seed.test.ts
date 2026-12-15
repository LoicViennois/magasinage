import { expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import { createUser, setup } from "./test.setup";

test("the preview demo group comes with two equal-split expenses", async () => {
  const t = setup();
  const alice = await createUser(t, "Alice", "admin");
  const bob = await createUser(t, "Bob", "user");
  await t.mutation(internal.seed.createDemoGroup, {
    emails: ["alice@example.com", "bob@example.com"],
  });

  const [group] = await alice.as.query(api.groups.list, {});
  const overview = await alice.as.query(api.expenses.overview, {
    groupId: group._id,
  });
  expect(overview.totalExpensesMinor).toBe(7200);
  expect(overview.entryCount).toBe(2);
  expect(
    overview.balances.find((b) => b.userId === alice.userId)?.balanceMinor,
  ).toBe(-2400);
  expect(
    overview.balances.find((b) => b.userId === bob.userId)?.balanceMinor,
  ).toBe(2400);

  const { page } = await alice.as.query(api.expenses.list, {
    groupId: group._id,
    paginationOpts: { numItems: 10, cursor: null },
  });
  expect(page.map((entry) => [entry.label, entry.paidByName])).toEqual([
    ["Courses", "Bob"],
    ["Boulangerie", "Alice"],
  ]);
});

test("the preview demo store and expenses carry the emojis the app would give them", async () => {
  const t = setup();
  const alice = await createUser(t, "Alice", "admin");
  await createUser(t, "Bob", "user");
  await t.mutation(internal.seed.createDemoGroup, {
    emails: ["alice@example.com", "bob@example.com"],
  });

  const [group] = await alice.as.query(api.groups.list, {});
  const stored = await t.run(async (ctx) => ({
    stores: await ctx.db.query("stores").collect(),
    expenses: await ctx.db.query("expenses").collect(),
  }));
  // Saved on the documents, as stores.create and expenses.add do.
  expect(stored.stores.map((s) => [s.name, s.emoji])).toEqual([
    ["Supermarché", "🛒"],
    ["Boulangerie", "🥖"],
  ]);
  expect(stored.expenses.map((e) => [e.label, e.emoji]).sort()).toEqual([
    ["Boulangerie", "🥖"],
    ["Courses", "🛒"],
  ]);
  const { page } = await alice.as.query(api.expenses.list, {
    groupId: group._id,
    paginationOpts: { numItems: 10, cursor: null },
  });
  expect(page.map((entry) => [entry.label, entry.emoji])).toEqual([
    ["Courses", "🛒"],
    ["Boulangerie", "🥖"],
  ]);
});

test("a preview seeded without expenses gets them once", async () => {
  const t = setup();
  const alice = await createUser(t, "Alice", "admin");
  await createUser(t, "Bob", "user");
  const emails = ["alice@example.com", "bob@example.com"];
  await t.mutation(internal.seed.createDemoGroup, { emails });
  // The state of a preview seeded before the demo expenses existed.
  await t.run(async (ctx) => {
    for (const table of [
      "expenses",
      "expenseTotals",
      "expenseBalances",
    ] as const) {
      for (const doc of await ctx.db.query(table).collect()) {
        await ctx.db.delete(table, doc._id);
      }
    }
  });

  await t.mutation(internal.seed.addDemoExpenses, { emails });
  await t.mutation(internal.seed.addDemoExpenses, { emails });

  const [group] = await alice.as.query(api.groups.list, {});
  const overview = await alice.as.query(api.expenses.overview, {
    groupId: group._id,
  });
  expect(overview.entryCount).toBe(2);
  expect(overview.totalExpensesMinor).toBe(7200);
});

test("every preview demo item is in a store", async () => {
  const t = setup();
  const alice = await createUser(t, "Alice", "admin");
  await createUser(t, "Bob", "user");
  await t.mutation(internal.seed.createDemoGroup, {
    emails: ["alice@example.com", "bob@example.com"],
  });

  const [group] = await alice.as.query(api.groups.list, {});
  const [stores, list] = await Promise.all([
    alice.as.query(api.stores.list, { groupId: group._id }),
    alice.as.query(api.items.list, { groupId: group._id }),
  ]);
  const storeName = new Map(stores.map((s) => [s._id, s.name]));
  expect(
    list.active.map((item) => [
      item.text,
      item.storeId && storeName.get(item.storeId),
    ]),
  ).toEqual([
    ["Lait", "Supermarché"],
    ["Café", "Supermarché"],
    ["Piles AA", "Supermarché"],
    ["Pain", "Boulangerie"],
  ]);
});
