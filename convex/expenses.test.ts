import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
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
    expect(overview.totalExpensesMinor).toBe(4000);
    expect(overview.entries).toHaveLength(1);
    expect(overview.entries[0]).toMatchObject({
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
    expect(edited.totalExpensesMinor).toBe(5000);
    expect(edited.entries[0]).toMatchObject({
      label: "Supermarché",
      amountMinor: 5000,
      paidBy: bob.userId,
    });

    // Ana deletes the expense.
    await ana.as.mutation(api.expenses.remove, { expenseId });
    const afterDelete = await bob.as.query(api.expenses.overview, { groupId });
    expect(afterDelete.entries).toHaveLength(0);
    expect(afterDelete.totalExpensesMinor).toBe(0);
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

  test("checking an item in a store sets the default expense label to that store @EXP-004", async () => {
    const { ana, bob, groupId } = await setupGroupWithTwoMembers();

    const bakeryId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Boulangerie",
    });
    const marketId = await ana.as.mutation(api.stores.create, {
      groupId,
      name: "Marché",
    });

    const breadId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Baguette",
      storeId: bakeryId,
    });
    const applesId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Pommes",
      storeId: marketId,
    });
    const milkId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Lait",
    });

    // Nothing checked yet -> no default label.
    expect(
      (await ana.as.query(api.expenses.settings, { groupId }))
        .lastCheckedStoreName,
    ).toBeNull();

    // Checking an item in Boulangerie sets the default label to "Boulangerie".
    await ana.as.mutation(api.items.setCompleted, {
      itemId: breadId,
      completed: true,
    });
    expect(
      (await bob.as.query(api.expenses.settings, { groupId }))
        .lastCheckedStoreName,
    ).toBe("Boulangerie");

    // Checking an item in Marché updates it to "Marché".
    await bob.as.mutation(api.items.setCompleted, {
      itemId: applesId,
      completed: true,
    });
    expect(
      (await ana.as.query(api.expenses.settings, { groupId }))
        .lastCheckedStoreName,
    ).toBe("Marché");

    // Deleting the store clears the default label gracefully.
    await ana.as.mutation(api.stores.remove, { storeId: marketId });
    expect(
      (await ana.as.query(api.expenses.settings, { groupId }))
        .lastCheckedStoreName,
    ).toBeNull();

    // Checking an item without a store leaves default label null.
    await ana.as.mutation(api.items.setCompleted, {
      itemId: breadId,
      completed: true,
    });
    expect(
      (await ana.as.query(api.expenses.settings, { groupId }))
        .lastCheckedStoreName,
    ).toBe("Boulangerie");
    await ana.as.mutation(api.items.setCompleted, {
      itemId: milkId,
      completed: true,
    });
    expect(
      (await ana.as.query(api.expenses.settings, { groupId }))
        .lastCheckedStoreName,
    ).toBeNull();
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
});
