import { describe, expect, test } from "vitest";
import type { Id } from "#convex/_generated/dataModel";
import type { Change, ChangeName } from "#/features/offline/changes";
import type { ExpenseEntry, ExpenseOverview } from "./expense-form";
import {
  applyExpenseChanges,
  applyOverviewChanges,
  previewExpense,
  previewSettlement,
} from "./pending";

const ana = "ana" as Id<"users">;
const gus = "gus" as Id<"users">;
const members = [
  { userId: ana, name: "Ana" },
  { userId: gus, name: "Gus" },
];

const expense = (
  id: string,
  amountMinor: number,
  paidAt: number,
  editing?: ExpenseEntry,
) =>
  previewExpense({
    id,
    at: paidAt,
    members,
    stores: [],
    values: { label: "Courses", amountMinor, paidBy: ana, paidAt },
    editing,
  });

/** An expense as the server lists it. */
const saved = (id: string, amountMinor: number, paidAt: number) => ({
  ...expense(id, amountMinor, paidAt),
  _id: id as Id<"expenses">,
  clientId: undefined,
});

function change(
  id: string,
  name: ChangeName,
  before: ExpenseEntry | null,
  after: ExpenseEntry | null,
) {
  return {
    id,
    name,
    args: {},
    userId: ana,
    groupId: "g",
    title: "",
    at: 1,
    preview: { before, after },
  } as unknown as Change;
}

const overview = (entry: ExpenseEntry): ExpenseOverview =>
  ({
    currency: "EUR",
    totalExpensesMinor: entry.amountMinor,
    entryCount: 1,
    balances: [
      {
        userId: ana,
        name: "Ana",
        isCurrentMember: true,
        balanceMinor: entry.amountMinor / 2,
      },
      {
        userId: gus,
        name: "Gus",
        isCurrentMember: true,
        balanceMinor: -entry.amountMinor / 2,
      },
    ],
    settlements: [],
  }) as unknown as ExpenseOverview;

describe("the expenses without network", () => {
  test("an expense shows at once at its date, and counts in the total and balances @OFF-001", () => {
    const old = saved("e1", 4000, 100);
    const added = expense("local-a", 1250, 200);
    const changes = [change("local-a", "expenses.add", null, added)];

    expect(applyExpenseChanges([old], changes, {}).map((e) => e._id)).toEqual([
      "local-a",
      "e1",
    ]);
    const result = applyOverviewChanges(overview(old), changes);
    expect(result.totalExpensesMinor).toBe(5250);
    expect(result.entryCount).toBe(2);
    expect(result.balances.map((b) => b.balanceMinor)).toEqual([2625, -2625]);
    expect(result.settlements).toMatchObject([
      { fromName: "Gus", toName: "Ana", amountMinor: 2625 },
    ]);
  });

  test("an expense just added can be edited, then removed @OFF-001", () => {
    const old = saved("e1", 4000, 100);
    const added = expense("local-a", 1250, 200);
    const edited = expense("local-b", 1500, 200, added);
    const changes = [
      change("local-a", "expenses.add", null, added),
      change("local-b", "expenses.update", added, edited),
    ];
    const listed = applyExpenseChanges([old], changes, {});
    expect(listed.map((e) => [e._id, e.amountMinor])).toEqual([
      ["local-a", 1500],
      ["e1", 4000],
    ]);
    // The next change starts from this version (OFF-004).
    expect(listed[0].version).toBe("local-b");

    changes.push(change("local-c", "expenses.remove", edited, null));
    expect(applyExpenseChanges([old], changes, {})).toEqual([old]);
    expect(applyOverviewChanges(overview(old), changes)).toMatchObject({
      totalExpensesMinor: 4000,
      entryCount: 1,
    });
  });

  test("an expense that arrived is not shown twice while the answer is missing @OFF-002", () => {
    const added = expense("local-a", 1250, 200);
    const arrived = { ...added, _id: "e2" as Id<"expenses"> };
    const changes = [change("local-a", "expenses.add", null, added)];
    expect(applyExpenseChanges([arrived], changes, {})).toEqual([arrived]);
  });

  test("an edit finds the expense by the id the server gave it @OFF-001", () => {
    const added = expense("local-a", 1250, 200);
    const arrived = { ...added, _id: "e2" as Id<"expenses"> };
    const edited = expense("local-b", 1500, 200, added);
    const [entry] = applyExpenseChanges(
      [arrived],
      [change("local-b", "expenses.update", added, edited)],
      { "local-a": "e2" },
    );
    expect(entry).toMatchObject({ _id: "e2", amountMinor: 1500 });
  });

  test("a reimbursement clears the debt at once, and can be edited @OFF-001 @EXP-007", () => {
    const old = saved("e1", 4000, 100);
    const settle = (id: string, amountMinor: number, editing?: ExpenseEntry) =>
      previewSettlement({
        id,
        at: 200,
        names: new Map(members.map((p) => [p.userId, p.name])),
        fromUserId: gus,
        toUserId: ana,
        amountMinor,
        editing,
      });
    const settled = settle("local-a", 2000);
    const changes = [change("local-a", "expenses.settle", null, settled)];
    const done = applyOverviewChanges(overview(old), changes);
    expect(done.balances.map((b) => b.balanceMinor)).toEqual([0, 0]);
    expect(done.settlements).toEqual([]);
    expect(done.totalExpensesMinor).toBe(4000);
    expect(applyExpenseChanges([], changes, {}, "settlement")).toMatchObject([
      { _id: "local-a", paidByName: "Gus", amountMinor: 2000 },
    ]);
    // Arrived, without its answer: shown once.
    const arrived = { ...settled, _id: "e2" as Id<"expenses"> };
    expect(applyExpenseChanges([arrived], changes, {})).toEqual([arrived]);

    const edited = settle("local-b", 1500, settled);
    changes.push(
      change("local-b", "expenses.updateSettlement", settled, edited),
    );
    expect(
      applyOverviewChanges(overview(old), changes).settlements,
    ).toMatchObject([{ fromName: "Gus", toName: "Ana", amountMinor: 500 }]);
    expect(applyExpenseChanges([], changes, {}, "settlement")).toMatchObject([
      { _id: "local-a", amountMinor: 1500, version: "local-b" },
    ]);
  });

  test("a removed expense comes back when the removal is undone @OFF-001 @EXP-011", () => {
    const old = saved("e1", 4000, 100);
    const changes = [
      change("local-a", "expenses.remove", old, null),
      change("local-b", "expenses.restore", null, old),
    ];
    expect(applyExpenseChanges([old], changes, {})).toEqual([old]);
    expect(applyOverviewChanges(overview(old), changes)).toMatchObject({
      totalExpensesMinor: 4000,
    });
  });
});
