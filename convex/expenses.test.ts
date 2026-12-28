import { describe, expect, inject, test, vi } from "vitest";
import { api } from "./_generated/api";
import { EXPENSE_EMOJI_CATEGORIES, filterPlaceEmojis } from "./lib/placeEmoji";
import { createUser, setup } from "./test.setup";

const errorCode = (code: string) =>
  expect.objectContaining({ data: expect.objectContaining({ code }) });

async function setupGroupWithTwoMembers() {
  const t = setup();
  const ana = await createUser(t, "Ana", "admin");
  const bob = await createUser(t, "Bob", "user");
  const outsider = await createUser(t, "Eve", "user");

  const groupId = await ana.as.mutation(api.groups.create, { name: "Coloc" });
  const { token } = await ana.as.mutation(api.invitations.create, { groupId });
  await bob.as.mutation(api.invitations.accept, { token });

  return { t, ana, bob, outsider, groupId };
}

describe("expenses", () => {
  test("members can add, edit, and delete expenses; non-members get NOT_FOUND @EXP-001", async () => {
    const { ana, bob, outsider, groupId } = await setupGroupWithTwoMembers();

    // Non-members cannot read or mutate expenses.
    await expect(
      outsider.as.query(api.expenses.overview, { groupId }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));
    await expect(
      outsider.as.mutation(api.expenses.add, {
        groupId,
        label: "Courses",
        amountMinor: 4000,
      }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));

    // Ana adds an expense with default equal split.
    const expenseId = await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Courses",
      amountMinor: 4000,
    });

    // Non-members cannot update or remove it.
    await expect(
      outsider.as.mutation(api.expenses.update, {
        expenseId,
        label: "Hack",
        amountMinor: 100,
        paidBy: ana.userId,
        splitMode: "equal",
      }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));
    await expect(
      outsider.as.mutation(api.expenses.remove, { expenseId }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));

    // Bob sees the expense in real time.
    const overview = await bob.as.query(api.expenses.overview, { groupId });
    const listAfterAdd = await bob.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 500, cursor: null },
    });
    expect(overview.totalExpensesMinor).toBe(4000);
    expect(overview.entryCount).toBe(1);
    expect(listAfterAdd.page).toHaveLength(1);
    expect(listAfterAdd.page[0]).toMatchObject({
      label: "Courses",
      amountMinor: 4000,
      paidBy: ana.userId,
      kind: "expense",
    });

    // Bob edits the expense.
    await bob.as.mutation(api.expenses.update, {
      expenseId,
      label: "Supermarché",
      amountMinor: 5000,
      paidBy: bob.userId,
      splitMode: "equal",
    });
    const edited = await ana.as.query(api.expenses.overview, { groupId });
    const listAfterEdit = await ana.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 500, cursor: null },
    });
    expect(edited.totalExpensesMinor).toBe(5000);
    expect(listAfterEdit.page[0]).toMatchObject({
      label: "Supermarché",
      amountMinor: 5000,
      paidBy: bob.userId,
    });

    // Ana deletes the expense.
    await ana.as.mutation(api.expenses.remove, { expenseId });
    const afterDelete = await bob.as.query(api.expenses.overview, { groupId });
    const listAfterDelete = await bob.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 500, cursor: null },
    });
    expect(afterDelete.entryCount).toBe(0);
    expect(listAfterDelete.page).toHaveLength(0);
    expect(afterDelete.totalExpensesMinor).toBe(0);
  });

  test("an expense is dated today by default, and its date can be chosen on add and on edit @EXP-010", async () => {
    const { ana, bob, groupId } = await setupGroupWithTwoMembers();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const listPage = async () =>
      (
        await bob.as.query(api.expenses.list, {
          groupId,
          paginationOpts: { numItems: 500, cursor: null },
        })
      ).page;

    const before = Date.now();
    const todayId = await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Aujourd'hui",
      amountMinor: 1000,
    });
    const after = Date.now();
    const [today] = await listPage();
    expect(today.paidAt).toBeGreaterThanOrEqual(before);
    expect(today.paidAt).toBeLessThanOrEqual(after);

    const yesterday = Date.now() - DAY_MS;
    const pastId = await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Hier",
      amountMinor: 2000,
      paidAt: yesterday,
    });
    const afterAdd = await listPage();
    expect(afterAdd.map((e) => e.label)).toEqual(["Aujourd'hui", "Hier"]);
    expect(afterAdd[1].paidAt).toBe(yesterday);

    // Editing the date reorders the history without touching amounts or balances.
    const balancesBefore = await bob.as.query(api.expenses.overview, {
      groupId,
    });
    await bob.as.mutation(api.expenses.update, {
      expenseId: todayId,
      label: "Aujourd'hui",
      amountMinor: 1000,
      paidBy: ana.userId,
      splitMode: "equal",
      paidAt: yesterday - 7 * DAY_MS,
    });
    const afterEdit = await listPage();
    expect(afterEdit.map((e) => e.label)).toEqual(["Hier", "Aujourd'hui"]);
    expect(afterEdit[1].paidAt).toBe(yesterday - 7 * DAY_MS);
    const balancesAfter = await bob.as.query(api.expenses.overview, {
      groupId,
    });
    expect(balancesAfter.totalExpensesMinor).toBe(
      balancesBefore.totalExpensesMinor,
    );
    expect(balancesAfter.balances).toEqual(balancesBefore.balances);

    // Omitting the date on edit keeps the existing one.
    await ana.as.mutation(api.expenses.update, {
      expenseId: pastId,
      label: "Hier",
      amountMinor: 2500,
      paidBy: ana.userId,
      splitMode: "equal",
    });
    expect((await listPage())[0].paidAt).toBe(yesterday);
  });

  test("an expense date cannot be in the future or before the year 2000 @EXP-010", async () => {
    const { ana, groupId } = await setupGroupWithTwoMembers();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const expenseId = await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Courses",
      amountMinor: 1000,
    });

    for (const paidAt of [
      Date.now() + 3 * DAY_MS,
      Date.UTC(1999, 11, 31),
      Number.NaN,
      Date.now() + 0.5,
    ]) {
      await expect(
        ana.as.mutation(api.expenses.add, {
          groupId,
          label: "Courses",
          amountMinor: 1000,
          paidAt,
        }),
      ).rejects.toMatchObject(errorCode("INVALID_ARGUMENT"));
      await expect(
        ana.as.mutation(api.expenses.update, {
          expenseId,
          label: "Courses",
          amountMinor: 1000,
          paidBy: ana.userId,
          splitMode: "equal",
          paidAt,
        }),
      ).rejects.toMatchObject(errorCode("INVALID_ARGUMENT"));
    }

    const overview = await ana.as.query(api.expenses.overview, { groupId });
    expect(overview.entryCount).toBe(1);
  });

  test("members can configure currency and default split ratios @EXP-002 @EXP-003", async () => {
    const { ana, bob, outsider, groupId } = await setupGroupWithTwoMembers();

    // Defaults: EUR and equal split.
    const initial = await ana.as.query(api.expenses.settings, { groupId });
    expect(initial.currency).toBe("EUR");
    expect(initial.splitMode).toBe("equal");

    // Non-members cannot read or update settings.
    await expect(
      outsider.as.query(api.expenses.settings, { groupId }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));
    await expect(
      outsider.as.mutation(api.expenses.updateSettings, {
        groupId,
        currency: "CAD",
        splitMode: "equal",
      }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));

    // Rejects percentages that do not sum to 100.
    await expect(
      ana.as.mutation(api.expenses.updateSettings, {
        groupId,
        currency: "CAD",
        splitMode: "percentage",
        defaultShares: [
          { userId: ana.userId, percentage: 60 },
          { userId: bob.userId, percentage: 30 },
        ],
      }),
    ).rejects.toMatchObject(errorCode("INVALID_ARGUMENT"));

    // Save CAD and 60/40 default split.
    await ana.as.mutation(api.expenses.updateSettings, {
      groupId,
      currency: "CAD",
      splitMode: "percentage",
      defaultShares: [
        { userId: ana.userId, percentage: 60 },
        { userId: bob.userId, percentage: 40 },
      ],
    });

    const updated = await bob.as.query(api.expenses.settings, { groupId });
    expect(updated.currency).toBe("CAD");
    expect(updated.splitMode).toBe("percentage");
    expect(updated.defaultShares).toEqual(
      expect.arrayContaining([
        { userId: ana.userId, percentage: 60 },
        { userId: bob.userId, percentage: 40 },
      ]),
    );

    // Adding an expense without explicit split uses the 60/40 default.
    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Courses",
      amountMinor: 10000,
    });

    // Adding another expense with custom 50/50 split overrides for this expense only.
    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Restaurant",
      amountMinor: 4000,
      splitMode: "percentage",
      splits: [
        { userId: ana.userId, percentage: 50 },
        { userId: bob.userId, percentage: 50 },
      ],
    });

    const overview = await ana.as.query(api.expenses.overview, { groupId });
    expect(overview.currency).toBe("CAD");
    expect(overview.totalExpensesMinor).toBe(14000);
    // Ana paid 140.00; Ana's share is 60.00 + 20.00 = 80.00 -> Ana is owed +60.00.
    // Bob paid 0.00; Bob's share is 40.00 + 20.00 = 60.00 -> Bob owes -60.00.
    const anaBalance = overview.balances.find((b) => b.userId === ana.userId);
    const bobBalance = overview.balances.find((b) => b.userId === bob.userId);
    expect(anaBalance?.balanceMinor).toBe(6000);
    expect(bobBalance?.balanceMinor).toBe(-6000);
    expect(overview.settlements).toEqual([
      expect.objectContaining({
        fromUserId: bob.userId,
        toUserId: ana.userId,
        amountMinor: 6000,
      }),
    ]);

    // Group default split remains 60/40.
    const stillDefault = await ana.as.query(api.expenses.settings, { groupId });
    expect(stillDefault.splitMode).toBe("percentage");
  });

  test("an amount split keeps each typed amount to the cent, on add and on edit @EXP-003", async () => {
    const { ana, bob, outsider, groupId } = await setupGroupWithTwoMembers();

    // 1 234,56 € + 8 765,44 € = 10 000,00 €: not representable with 2-decimal percentages.
    const expenseId = await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Travaux",
      amountMinor: 1_000_000,
      splitMode: "amount",
      splitAmounts: [
        { userId: ana.userId, amountMinor: 123_456 },
        { userId: bob.userId, amountMinor: 876_544 },
      ],
    });

    const added = await bob.as.query(api.expenses.overview, { groupId });
    const addedList = await bob.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 500, cursor: null },
    });
    expect(addedList.page[0].splitMode).toBe("amount");
    expect(
      addedList.page[0].splits.map((s) => [s.userId, s.amountMinor]),
    ).toEqual([
      [ana.userId, 123_456],
      [bob.userId, 876_544],
    ]);
    expect(
      added.balances.find((b) => b.userId === bob.userId)?.balanceMinor,
    ).toBe(-876_544);

    // Editing keeps exact amounts too.
    await bob.as.mutation(api.expenses.update, {
      expenseId,
      label: "Travaux",
      amountMinor: 30_001,
      paidBy: ana.userId,
      splitMode: "amount",
      splitAmounts: [
        { userId: ana.userId, amountMinor: 10_001 },
        { userId: bob.userId, amountMinor: 20_000 },
      ],
    });
    const editedList = await ana.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 500, cursor: null },
    });
    expect(
      editedList.page[0].splits.map((s) => [s.userId, s.amountMinor]),
    ).toEqual([
      [ana.userId, 10_001],
      [bob.userId, 20_000],
    ]);

    // The typed amounts must add up to the expense amount.
    await expect(
      ana.as.mutation(api.expenses.add, {
        groupId,
        label: "Courses",
        amountMinor: 1000,
        splitMode: "amount",
        splitAmounts: [
          { userId: ana.userId, amountMinor: 500 },
          { userId: bob.userId, amountMinor: 499 },
        ],
      }),
    ).rejects.toMatchObject(errorCode("INVALID_ARGUMENT"));

    // Only members can receive a share.
    await expect(
      ana.as.mutation(api.expenses.add, {
        groupId,
        label: "Courses",
        amountMinor: 1000,
        splitMode: "amount",
        splitAmounts: [
          { userId: ana.userId, amountMinor: 500 },
          { userId: outsider.userId, amountMinor: 500 },
        ],
      }),
    ).rejects.toMatchObject(errorCode("INVALID_ARGUMENT"));

    // Amounts are non-negative whole cents.
    await expect(
      ana.as.mutation(api.expenses.add, {
        groupId,
        label: "Courses",
        amountMinor: 1000,
        splitMode: "amount",
        splitAmounts: [
          { userId: ana.userId, amountMinor: 1000.5 },
          { userId: bob.userId, amountMinor: -0.5 },
        ],
      }),
    ).rejects.toMatchObject(errorCode("INVALID_ARGUMENT"));
  });

  test("non-members get NOT_FOUND on reimbursements and label suggestions @EXP-005 @EXP-007", async () => {
    const { ana, bob, outsider, groupId } = await setupGroupWithTwoMembers();

    await expect(
      outsider.as.query(api.expenses.labelSuggestions, { groupId }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));
    await expect(
      outsider.as.mutation(api.expenses.settle, {
        groupId,
        fromUserId: bob.userId,
        toUserId: ana.userId,
        amountMinor: 1000,
      }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));

    const settlementId = await ana.as.mutation(api.expenses.settle, {
      groupId,
      fromUserId: bob.userId,
      toUserId: ana.userId,
      amountMinor: 1000,
    });

    await expect(
      outsider.as.mutation(api.expenses.updateSettlement, {
        expenseId: settlementId,
        fromUserId: outsider.userId,
        toUserId: ana.userId,
        amountMinor: 1,
      }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));
    await expect(
      outsider.as.mutation(api.expenses.remove, { expenseId: settlementId }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));

    // The reimbursement is untouched.
    const listAfterOutsider = await ana.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 500, cursor: null },
    });
    expect(listAfterOutsider.page).toEqual([
      expect.objectContaining({
        _id: settlementId,
        kind: "settlement",
        paidBy: bob.userId,
        amountMinor: 1000,
      }),
    ]);

    // Members cannot reference non-members in expenses or reimbursements.
    await expect(
      ana.as.mutation(api.expenses.add, {
        groupId,
        label: "Courses",
        amountMinor: 1000,
        paidBy: outsider.userId,
      }),
    ).rejects.toMatchObject(errorCode("INVALID_ARGUMENT"));
    await expect(
      ana.as.mutation(api.expenses.settle, {
        groupId,
        fromUserId: outsider.userId,
        toUserId: ana.userId,
        amountMinor: 500,
      }),
    ).rejects.toMatchObject(errorCode("INVALID_ARGUMENT"));
    await expect(
      ana.as.mutation(api.expenses.updateSettlement, {
        expenseId: settlementId,
        fromUserId: bob.userId,
        toUserId: outsider.userId,
        amountMinor: 500,
      }),
    ).rejects.toMatchObject(errorCode("INVALID_ARGUMENT"));
  });

  test("new members receive a 1/N default share under custom percentage splits @EXP-002", async () => {
    const { t, ana, bob, groupId } = await setupGroupWithTwoMembers();

    // Custom percentage split 60/40, then Charlie joins -> 40% / 26.67% / 33.33%.
    await ana.as.mutation(api.expenses.updateSettings, {
      groupId,
      currency: "EUR",
      splitMode: "percentage",
      defaultShares: [
        { userId: ana.userId, percentage: 60 },
        { userId: bob.userId, percentage: 40 },
      ],
    });

    const charlie = await createUser(t, "Charlie", "user");
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await charlie.as.mutation(api.invitations.accept, { token });

    const pctSettings = await ana.as.query(api.expenses.settings, { groupId });
    expect(pctSettings.defaultShares).toEqual([
      { userId: ana.userId, percentage: 40 },
      { userId: bob.userId, percentage: 26.67 },
      { userId: charlie.userId, percentage: 33.33 },
    ]);
  });

  test("expense history is paginated and supports filtering by kind; non-members get NOT_FOUND @EXP-001 @EXP-007", async () => {
    const { ana, bob, outsider, groupId } = await setupGroupWithTwoMembers();

    await expect(
      outsider.as.query(api.expenses.list, {
        groupId,
        paginationOpts: { numItems: 2, cursor: null },
      }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));

    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "First",
      amountMinor: 1000,
    });
    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Second",
      amountMinor: 2000,
    });
    await ana.as.mutation(api.expenses.settle, {
      groupId,
      fromUserId: bob.userId,
      toUserId: ana.userId,
      amountMinor: 500,
    });

    const page1 = await ana.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 2, cursor: null },
    });
    expect(page1.page).toHaveLength(2);
    expect(page1.isDone).toBe(false);

    const page2 = await ana.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 2, cursor: page1.continueCursor },
    });
    expect(page2.page).toHaveLength(1);
    expect(page2.isDone).toBe(true);

    const settlementsOnly = await ana.as.query(api.expenses.list, {
      groupId,
      kind: "settlement",
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(settlementsOnly.page).toHaveLength(1);
    expect(settlementsOnly.page[0]).toMatchObject({
      kind: "settlement",
      label: "",
      amountMinor: 500,
    });
  });

  test("suggests frequent group labels, group stores, and common labels filtered by query @EXP-005", async () => {
    const { ana, groupId } = await setupGroupWithTwoMembers();

    await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Biocoop",
    });

    // Common labels and group stores appear before any expenses exist.
    const initial = await ana.as.query(api.expenses.labelSuggestions, {
      groupId,
    });
    expect(initial.map((s) => s.label)).toContain("Biocoop");
    expect(initial.map((s) => s.label)).toContain("Courses");

    // Frequently used labels rise to the top.
    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Épicerie bio",
      amountMinor: 1200,
    });
    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Épicerie bio",
      amountMinor: 1800,
    });

    const afterUse = await ana.as.query(api.expenses.labelSuggestions, {
      groupId,
    });
    expect(afterUse[0]).toMatchObject({
      label: "Épicerie bio",
      reason: "frequent",
    });

    // Accent- and case-insensitive filtering works.
    const filtered = await ana.as.query(api.expenses.labelSuggestions, {
      groupId,
      query: "epic",
    });
    expect(filtered.map((s) => s.label)).toContain("Épicerie bio");
  });

  test("falls back to the usual labels when the query matches nothing @EXP-005", async () => {
    const { ana, groupId } = await setupGroupWithTwoMembers();

    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Épicerie bio",
      amountMinor: 1200,
    });

    const unmatched = await ana.as.query(api.expenses.labelSuggestions, {
      groupId,
      query: "zzzqx",
    });
    expect(unmatched.length).toBeGreaterThan(0);
    expect(unmatched[0]).toMatchObject({
      label: "Épicerie bio",
      reason: "frequent",
    });
    expect(unmatched.map((s) => s.label)).toContain("Pharmacie");

    // A query that matches something stays strictly filtered.
    const matched = await ana.as.query(api.expenses.labelSuggestions, {
      groupId,
      query: "pharm",
    });
    expect(matched.map((s) => s.label)).toEqual(["Pharmacie"]);
  });

  test("validating a settlement zeroes balances without increasing total expenses, and deleting it restores balances @EXP-006 @EXP-007", async () => {
    const { t, ana, bob, groupId } = await setupGroupWithTwoMembers();
    const charlie = await createUser(t, "Charlie", "user");
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await charlie.as.mutation(api.invitations.accept, { token });

    // Ana pays 90.00 split equally among 3 -> Bob owes 30, Charlie owes 30.
    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Courses",
      amountMinor: 9000,
    });

    const before = await ana.as.query(api.expenses.overview, { groupId });
    expect(before.totalExpensesMinor).toBe(9000);
    expect(before.settlements).toHaveLength(2);

    // Validate Bob -> Ana 30.00 reimbursement.
    const settlementId = await bob.as.mutation(api.expenses.settle, {
      groupId,
      fromUserId: bob.userId,
      toUserId: ana.userId,
      amountMinor: 3000,
    });

    const afterOne = await ana.as.query(api.expenses.overview, { groupId });
    // Total expenses must NOT include reimbursements.
    expect(afterOne.totalExpensesMinor).toBe(9000);
    expect(
      afterOne.balances.find((b) => b.userId === bob.userId)?.balanceMinor,
    ).toBe(0);
    expect(afterOne.settlements).toEqual([
      expect.objectContaining({
        fromUserId: charlie.userId,
        toUserId: ana.userId,
        amountMinor: 3000,
      }),
    ]);

    // Validate Charlie -> Ana 30.00 -> everyone is settled!
    await ana.as.mutation(api.expenses.settle, {
      groupId,
      fromUserId: charlie.userId,
      toUserId: ana.userId,
      amountMinor: 3000,
    });

    const settled = await ana.as.query(api.expenses.overview, { groupId });
    expect(settled.totalExpensesMinor).toBe(9000);
    expect(settled.settlements).toHaveLength(0);
    for (const b of settled.balances) {
      expect(b.balanceMinor).toBe(0);
    }

    // Editing a validated reimbursement adjusts balances without changing total expenses.
    await bob.as.mutation(api.expenses.updateSettlement, {
      expenseId: settlementId,
      fromUserId: bob.userId,
      toUserId: ana.userId,
      amountMinor: 2500,
    });
    const afterEdit = await ana.as.query(api.expenses.overview, { groupId });
    expect(afterEdit.totalExpensesMinor).toBe(9000);
    expect(
      afterEdit.balances.find((b) => b.userId === bob.userId)?.balanceMinor,
    ).toBe(-500);
    expect(afterEdit.settlements).toEqual([
      expect.objectContaining({
        fromUserId: bob.userId,
        toUserId: ana.userId,
        amountMinor: 500,
      }),
    ]);

    // Deleting a reimbursement restores the prior balance.
    await ana.as.mutation(api.expenses.remove, { expenseId: settlementId });
    const restored = await ana.as.query(api.expenses.overview, { groupId });
    expect(
      restored.balances.find((b) => b.userId === bob.userId)?.balanceMinor,
    ).toBe(-3000);
    expect(restored.settlements).toEqual([
      expect.objectContaining({
        fromUserId: bob.userId,
        toUserId: ana.userId,
        amountMinor: 3000,
      }),
    ]);
  });

  test("adding a member does not recalculate past expenses @EXP-008", async () => {
    const { t, groupId, ana, bob } = await setupGroupWithTwoMembers();

    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Courses",
      amountMinor: 4000,
    });

    const charlie = await createUser(t, "Charlie");
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await charlie.as.mutation(api.invitations.accept, { token });

    const overview = await ana.as.query(api.expenses.overview, { groupId });
    const entries = await ana.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 500, cursor: null },
    });
    expect(entries.page).toHaveLength(1);
    expect(entries.page[0].splits).toEqual([
      expect.objectContaining({
        userId: ana.userId,
        amountMinor: 2000,
        percentage: 50,
      }),
      expect.objectContaining({
        userId: bob.userId,
        amountMinor: 2000,
        percentage: 50,
      }),
    ]);
    expect(
      overview.balances.find((b) => b.userId === ana.userId)?.balanceMinor,
    ).toBe(2000);
    expect(
      overview.balances.find((b) => b.userId === bob.userId)?.balanceMinor,
    ).toBe(-2000);
    expect(
      overview.balances.find((b) => b.userId === charlie.userId)?.balanceMinor,
    ).toBe(0);
  });

  test("removing a member keeps past expenses, reimbursements, and balances unchanged @EXP-008", async () => {
    const { t, groupId, ana, bob } = await setupGroupWithTwoMembers();
    const charlie = await createUser(t, "Charlie");
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await charlie.as.mutation(api.invitations.accept, { token });

    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Courses",
      amountMinor: 6000,
    });

    await charlie.as.mutation(api.expenses.add, {
      groupId,
      label: "Essence",
      amountMinor: 3000,
    });

    await ana.as.mutation(api.expenses.settle, {
      groupId,
      fromUserId: bob.userId,
      toUserId: charlie.userId,
      amountMinor: 500,
    });

    await ana.as.mutation(api.groups.removeMember, {
      groupId,
      userId: charlie.userId,
    });

    const overview = await ana.as.query(api.expenses.overview, { groupId });
    const entries = await ana.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 500, cursor: null },
    });
    expect(entries.page).toHaveLength(3);
    const byLabel = new Map(entries.page.map((e) => [e.label, e]));
    expect(byLabel.get("Courses")?.splits).toHaveLength(3);
    expect(byLabel.get("Essence")?.paidBy).toBe(charlie.userId);
    // Ana: +6000 - 2000 - 1000 = +3000
    // Bob: -2000 - 1000 + 500 = -2500
    // Charlie: +3000 - 2000 - 1000 - 500 = -500
    expect(
      overview.balances.find((b) => b.userId === ana.userId)?.balanceMinor,
    ).toBe(3000);
    expect(
      overview.balances.find((b) => b.userId === bob.userId)?.balanceMinor,
    ).toBe(-2500);
    expect(
      overview.balances.find((b) => b.userId === charlie.userId),
    ).toMatchObject({
      balanceMinor: -500,
      isCurrentMember: false,
    });
  });
});

describe("expense emojis", () => {
  const emojiCases = inject("specTables")["EXP-009"].map((row) => ({
    label: row["Libellé"],
    expected: row["Emoji"],
  }));

  test.for(emojiCases)(
    "an expense labeled $label gets $expected by default @EXP-009",
    async ({ label, expected }) => {
      const { ana, groupId } = await setupGroupWithTwoMembers();
      await ana.as.mutation(api.expenses.add, {
        groupId,
        label,
        amountMinor: 1000,
      });
      const { page } = await ana.as.query(api.expenses.list, {
        groupId,
        paginationOpts: { numItems: 10, cursor: null },
      });
      expect(page[0]).toMatchObject({ label, emoji: expected });
    },
  );

  test("an expense takes the emoji of the store it is named after @EXP-009", async () => {
    const { ana, bob, outsider, groupId } = await setupGroupWithTwoMembers();
    await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Boulangerie",
      emoji: "🥐",
    });
    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "boulangerie",
      amountMinor: 1200,
    });
    await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Restaurant",
      amountMinor: 4000,
    });
    const list = async () =>
      (
        await bob.as.query(api.expenses.list, {
          groupId,
          paginationOpts: { numItems: 10, cursor: null },
        })
      ).page.map((e) => [e.label, e.emoji]);
    expect(await list()).toEqual([
      ["Restaurant", "🍽️"],
      ["boulangerie", "🥐"],
    ]);

    // Suggestions carry the emoji their label would get.
    const suggestions = await bob.as.query(api.expenses.labelSuggestions, {
      groupId,
      query: "boulangerie",
    });
    expect(suggestions[0]).toMatchObject({ emoji: "🥐" });

    await expect(
      outsider.as.query(api.expenses.labelSuggestions, { groupId }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));
  });

  test("a label already used takes the emoji of its most recent expense @EXP-009", async () => {
    const { ana, bob, outsider, groupId } = await setupGroupWithTwoMembers();
    const day = 24 * 60 * 60 * 1000;
    const add = async (label: string, daysAgo: number, emoji?: string) =>
      await ana.as.mutation(api.expenses.add, {
        groupId,
        label,
        emoji,
        amountMinor: 2000,
        paidAt: Date.now() - daysAgo * day,
      });
    await add("Minifundi", 2, "☕");
    // Older, although added later.
    await add("Minifundi", 5, "🍕");
    const nextId = await add("  minifundí ", 0);
    const emojiOf = async (expenseId: string) =>
      (
        await bob.as.query(api.expenses.list, {
          groupId,
          paginationOpts: { numItems: 10, cursor: null },
        })
      ).page.find((e) => e._id === expenseId)?.emoji;
    expect(await emojiOf(nextId)).toBe("☕");

    const [suggestion] = await bob.as.query(api.expenses.labelSuggestions, {
      groupId,
      query: "minif",
    });
    expect(suggestion).toMatchObject({ emoji: "☕" });
    expect(
      await bob.as.query(api.expenses.labelEmojis, { groupId }),
    ).toContainEqual({ label: "minifundi", emoji: "☕" });
    await expect(
      outsider.as.query(api.expenses.labelEmojis, { groupId }),
    ).rejects.toMatchObject(errorCode("NOT_FOUND"));

    // Renaming an expense to a known label takes its emoji too.
    const otherId = await add("Machin", 0);
    await ana.as.mutation(api.expenses.update, {
      expenseId: otherId,
      label: "Minifundi",
      amountMinor: 2000,
      paidBy: ana.userId,
      splitMode: "equal",
    });
    expect(await emojiOf(otherId)).toBe("☕");
  });

  test("a member chooses the emoji of an expense, which follows its label until chosen @EXP-009", async () => {
    const { ana, bob, groupId } = await setupGroupWithTwoMembers();
    const expenseId = await ana.as.mutation(api.expenses.add, {
      groupId,
      label: "Machin",
      emoji: "🍕",
      amountMinor: 2000,
    });
    const emoji = async () =>
      (
        await bob.as.query(api.expenses.list, {
          groupId,
          paginationOpts: { numItems: 10, cursor: null },
        })
      ).page[0].emoji;
    const edit = (args: { label: string; emoji?: string }) =>
      bob.as.mutation(api.expenses.update, {
        expenseId,
        amountMinor: 2000,
        paidBy: ana.userId,
        splitMode: "equal",
        ...args,
      });
    expect(await emoji()).toBe("🍕");

    // Changing something else keeps the chosen emoji.
    await edit({ label: "Machin" });
    expect(await emoji()).toBe("🍕");

    // A new label without a chosen emoji takes the emoji of that label.
    await edit({ label: "Taxi" });
    expect(await emoji()).toBe("🚕");

    await edit({ label: "Taxi", emoji: "🛺" });
    expect(await emoji()).toBe("🛺");

    await expect(edit({ label: "Taxi", emoji: "abc" })).rejects.toMatchObject(
      errorCode("INVALID_ARGUMENT"),
    );
  });

  test("an expense created before emojis shows the emoji of its label, and a reimbursement none @EXP-009", async () => {
    const { t, ana, bob, groupId } = await setupGroupWithTwoMembers();
    await t.run(async (ctx) => {
      await ctx.db.insert("expenses", {
        groupId,
        kind: "expense",
        label: "Cinéma",
        amountMinor: 1000,
        paidBy: ana.userId,
        splitMode: "equal",
        splits: [
          { userId: ana.userId, amountMinor: 500, percentage: 50 },
          { userId: bob.userId, amountMinor: 500, percentage: 50 },
        ],
        paidAt: Date.now(),
        createdBy: ana.userId,
      });
    });
    await bob.as.mutation(api.expenses.settle, {
      groupId,
      fromUserId: bob.userId,
      toUserId: ana.userId,
      amountMinor: 500,
    });
    const { page } = await ana.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(page.map((e) => [e.kind, e.emoji])).toEqual([
      ["settlement", undefined],
      ["expense", "🎬"],
    ]);
  });

  test("the emojis proposed for an expense include its default one @EXP-009", () => {
    const proposed = filterPlaceEmojis("", EXPENSE_EMOJI_CATEGORIES).map(
      (entry) => entry.emoji,
    );
    expect(proposed).toContain("💸");
  });

  test("a removed expense or reimbursement can be restored as it was for 10 minutes, once, by members only @EXP-011", async () => {
    vi.useFakeTimers();
    try {
      const { t, ana, bob, outsider, groupId } =
        await setupGroupWithTwoMembers();
      const DAY_MS = 24 * 60 * 60 * 1000;
      const paidAt = Date.now() - DAY_MS;
      const expenseId = await ana.as.mutation(api.expenses.add, {
        groupId,
        label: "Courses",
        amountMinor: 4000,
        paidBy: bob.userId,
        emoji: "🍕",
        paidAt,
      });
      const listPage = async () =>
        (
          await bob.as.query(api.expenses.list, {
            groupId,
            paginationOpts: { numItems: 500, cursor: null },
          })
        ).page;
      const [original] = await listPage();
      const before = await bob.as.query(api.expenses.overview, { groupId });

      const removedId = await ana.as.mutation(api.expenses.remove, {
        expenseId,
      });
      expect(await listPage()).toHaveLength(0);

      // A non-member cannot restore it.
      await expect(
        outsider.as.mutation(api.expenses.restore, { removedId }),
      ).rejects.toMatchObject(errorCode("NOT_FOUND"));

      // Bob restores it: same entry, same totals and balances.
      await bob.as.mutation(api.expenses.restore, { removedId });
      const [restored] = await listPage();
      const { _id: _a, _creationTime: _b, ...originalFields } = original;
      const { _id: _c, _creationTime: _d, ...restoredFields } = restored;
      expect(restoredFields).toEqual(originalFields);
      expect(await bob.as.query(api.expenses.overview, { groupId })).toEqual(
        before,
      );

      // Only once.
      await expect(
        ana.as.mutation(api.expenses.restore, { removedId }),
      ).rejects.toMatchObject(errorCode("NOT_FOUND"));

      // A reimbursement too.
      const settlementId = await bob.as.mutation(api.expenses.settle, {
        groupId,
        fromUserId: ana.userId,
        toUserId: bob.userId,
        amountMinor: 2000,
      });
      const settled = await ana.as.query(api.expenses.overview, { groupId });
      const removedSettlement = await ana.as.mutation(api.expenses.remove, {
        expenseId: settlementId,
      });
      await ana.as.mutation(api.expenses.restore, {
        removedId: removedSettlement,
      });
      expect(await ana.as.query(api.expenses.overview, { groupId })).toEqual(
        settled,
      );

      // After 10 minutes, the removal is final.
      const [latest] = await listPage();
      const lateId = await ana.as.mutation(api.expenses.remove, {
        expenseId: latest._id,
      });
      vi.advanceTimersByTime(10 * 60 * 1000 + 1);
      await t.finishInProgressScheduledFunctions();
      await expect(
        ana.as.mutation(api.expenses.restore, { removedId: lateId }),
      ).rejects.toMatchObject(errorCode("NOT_FOUND"));
    } finally {
      vi.useRealTimers();
    }
  });
});
