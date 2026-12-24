import type { Id } from "#convex/_generated/dataModel";
import { DEFAULT_CURRENCY, formatMinorAmount } from "#convex/lib/expenseMath";
import type { CurrencyCode } from "#convex/lib/expenseMath";
import { toast } from "#/components/ui/toast";
import { outbox } from "#/features/offline/outbox";
import { useMakeChange } from "#/features/offline/use-outbox";
import { locale, m } from "#/i18n";
import type { ExpenseEntry } from "./expense-form";

/**
 * Removes an expense or a reimbursement, then offers to put it back with a
 * toast, as for an item of the list (EXP-011).
 */
export function useRemoveExpenseWithUndo(
  groupId: Id<"groups">,
  currency: CurrencyCode = DEFAULT_CURRENCY,
) {
  const makeChange = useMakeChange(groupId);

  return (entry: ExpenseEntry) => {
    const label =
      entry.kind === "settlement"
        ? m.expenses.reimbursementEntryTitle(
            entry.paidByName,
            entry.splits[0]?.name ?? "",
          )
        : entry.label;
    const amount = formatMinorAmount(entry.amountMinor, currency, locale);
    const removalId = makeChange(
      "expenses.remove",
      { expenseId: entry._id, baseVersion: entry.version ?? null },
      m.offline.changes.removeExpense(label, amount),
      () => ({ before: entry, after: null }),
    );
    // The toast stays while it slides away: a second tap must not restore
    // the entry twice.
    let restored = false;
    const toastId = toast.add({
      title:
        entry.kind === "settlement"
          ? m.expenses.removedSettlement
          : m.expenses.removedExpense(entry.label),
      timeout: 6000,
      actionProps: {
        children: m.items.undo,
        onClick: () => {
          if (restored) return;
          restored = true;
          toast.close(toastId);
          // Not sent yet, the removal is simply forgotten.
          if (!outbox.cancel(removalId)) {
            makeChange(
              "expenses.restore",
              // Known as the id of what the removal put aside.
              { removedId: removalId as Id<"removedExpenses"> },
              m.offline.changes.restoreExpense(label, amount),
              () => ({ before: null, after: entry }),
            );
          }
        },
      },
    });
  };
}
