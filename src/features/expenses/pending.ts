/**
 * Shows the changes waiting to be sent on top of the last known expenses,
 * total and balances (spec OFF-001).
 */
import type { Id } from "#convex/_generated/dataModel";
import {
  computeBalances,
  computeOptimalSettlements,
} from "#convex/lib/expenseMath";
import type { ExpenseSplitMode } from "#convex/lib/expenseMath";
import { buildExpenseSplits } from "#convex/lib/expenseSplits";
import { resolveExpenseEmoji } from "#convex/lib/placeEmoji";
import type { Change, ChangeName } from "#/features/offline/changes";
import type { ExpenseEntry, ExpenseOverview } from "./expense-form";

const CREATIONS: ReadonlySet<ChangeName> = new Set([
  "expenses.add",
  "expenses.settle",
]);
const EDITS: ReadonlySet<ChangeName> = new Set([
  "expenses.update",
  "expenses.updateSettlement",
]);

/** Most recent first, as the server lists them. */
function byDate(a: ExpenseEntry, b: ExpenseEntry) {
  return b.paidAt - a.paidAt || b._creationTime - a._creationTime;
}

export function applyExpenseChanges(
  entries: Array<ExpenseEntry>,
  changes: ReadonlyArray<Change>,
  ids: Readonly<Record<string, string>>,
  kind?: ExpenseEntry["kind"],
): Array<ExpenseEntry> {
  const relevant = changes.filter((change) => {
    const entry = change.preview?.after ?? change.preview?.before;
    return entry && (kind === undefined || entry.kind === kind);
  });
  if (relevant.length === 0) {
    return entries;
  }
  let result = entries;
  for (const { id: changeId, name, preview } of relevant) {
    const id = (preview?.before ?? preview?.after)?._id ?? "";
    const known = ids[id] ?? id;
    const isIt = (entry: ExpenseEntry) =>
      entry._id === known || entry._id === id || entry.clientId === id;
    const current = result.find(isIt);
    if (CREATIONS.has(name) && (current || ids[changeId])) {
      // Arrived already: only the answer is missing.
      continue;
    }
    if (EDITS.has(name) && !current) {
      // Removed by another member, or not loaded yet.
      continue;
    }
    result = result.filter((entry) => entry !== current);
    if (preview?.after) {
      result = [
        ...result,
        {
          ...preview.after,
          _id: current?._id ?? preview.after._id,
          _creationTime: current?._creationTime ?? preview.after._creationTime,
        },
      ];
    }
  }
  return [...result].sort(byDate);
}

export function applyOverviewChanges(
  overview: ExpenseOverview,
  changes: ReadonlyArray<Change>,
): ExpenseOverview {
  const previews = changes.flatMap((change) => change.preview ?? []);
  if (previews.length === 0) {
    return overview;
  }
  let { totalExpensesMinor, entryCount } = overview;
  const deltas = new Map<string, number>();
  const count = (entry: ExpenseEntry | null, sign: 1 | -1) => {
    if (!entry) {
      return;
    }
    entryCount += sign;
    if (entry.kind === "expense") {
      totalExpensesMinor += sign * entry.amountMinor;
    }
    for (const [userId, amount] of Object.entries(
      computeBalances([], [entry]),
    )) {
      deltas.set(userId, (deltas.get(userId) ?? 0) + sign * amount);
    }
  };
  for (const { before, after } of previews) {
    count(before, -1);
    count(after, 1);
  }

  const names = new Map<string, string>();
  for (const { before, after } of previews) {
    for (const entry of [before, after]) {
      if (entry) {
        names.set(entry.paidBy, entry.paidByName);
        entry.splits.forEach((s) => names.set(s.userId, s.name));
      }
    }
  }
  for (const balance of overview.balances) {
    names.set(balance.userId, balance.name);
  }
  const listed = new Set<string>(overview.balances.map((b) => b.userId));
  const balances = [
    ...overview.balances.map((b) => ({
      ...b,
      balanceMinor: b.balanceMinor + (deltas.get(b.userId) ?? 0),
    })),
    // Former members, listed only while they owe or are owed something.
    ...[...deltas]
      .filter(([userId, amount]) => !listed.has(userId) && amount !== 0)
      .map(([userId, balanceMinor]) => ({
        userId: userId as Id<"users">,
        name: names.get(userId) ?? "",
        isCurrentMember: false,
        balanceMinor,
      })),
  ].filter((b) => b.isCurrentMember || b.balanceMinor !== 0);
  return {
    ...overview,
    totalExpensesMinor,
    entryCount,
    balances,
    settlements: computeOptimalSettlements(balances).map((transfer) => ({
      fromUserId: transfer.fromUserId as Id<"users">,
      fromName: names.get(transfer.fromUserId) ?? "",
      toUserId: transfer.toUserId as Id<"users">,
      toName: names.get(transfer.toUserId) ?? "",
      amountMinor: transfer.amountMinor,
    })),
  };
}

/** The expense a form describes, as the server will save it. */
export function previewExpense({
  id,
  at,
  members,
  stores,
  values,
  editing,
}: {
  id: string;
  at: number;
  members: ReadonlyArray<{ userId: Id<"users">; name: string }>;
  stores: ReadonlyArray<{ name: string; emoji?: string }>;
  values: {
    label: string;
    emoji?: string;
    amountMinor: number;
    paidBy: Id<"users">;
    paidAt: number;
    splitMode?: ExpenseSplitMode;
    splits?: Array<{ userId: Id<"users">; percentage: number }>;
    splitAmounts?: Array<{ userId: Id<"users">; amountMinor: number }>;
  };
  editing?: ExpenseEntry;
}): ExpenseEntry {
  const nameOf = (userId: string) =>
    members.find((member) => member.userId === userId)?.name ?? "";
  const { splitMode, splits } = buildExpenseSplits(
    values.amountMinor,
    members.map((member) => member.userId),
    null,
    values.splitMode,
    values.splits,
    values.splitAmounts,
  );
  return {
    _id: editing?._id ?? (id as Id<"expenses">),
    _creationTime: editing?._creationTime ?? at,
    kind: "expense",
    label: values.label,
    emoji: values.emoji ?? resolveExpenseEmoji(values.label, stores),
    amountMinor: values.amountMinor,
    paidBy: values.paidBy,
    paidByName: nameOf(values.paidBy),
    paidAt: values.paidAt,
    splitMode,
    splits: splits.map((s) => ({ ...s, name: nameOf(s.userId) })),
    clientId: editing ? editing.clientId : id,
    version: id,
  };
}

/** The reimbursement a member validates or edits, as the server will save it. */
export function previewSettlement({
  id,
  at,
  names,
  fromUserId,
  toUserId,
  amountMinor,
  editing,
}: {
  id: string;
  at: number;
  names: ReadonlyMap<Id<"users">, string>;
  fromUserId: Id<"users">;
  toUserId: Id<"users">;
  amountMinor: number;
  editing?: ExpenseEntry;
}): ExpenseEntry {
  const nameOf = (userId: Id<"users">) => names.get(userId) ?? "";
  return {
    _id: editing?._id ?? (id as Id<"expenses">),
    _creationTime: editing?._creationTime ?? at,
    kind: "settlement",
    label: "",
    emoji: undefined,
    amountMinor,
    paidBy: fromUserId,
    paidByName: nameOf(fromUserId),
    paidAt: editing?.paidAt ?? at,
    splitMode: "percentage",
    splits: [
      {
        userId: toUserId,
        name: nameOf(toUserId),
        amountMinor,
        percentage: 100,
      },
    ],
    clientId: editing ? editing.clientId : id,
    version: id,
  };
}
