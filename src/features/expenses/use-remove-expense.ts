import { useMutation } from "convex/react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { toast } from "#/components/ui/toast";
import { m } from "#/i18n";
import { notifyError } from "#/lib/notify";

/**
 * Removes an expense or a reimbursement, then offers to put it back with a
 * toast, as for an item of the list (EXP-011). Resolves to whether it was
 * removed; a failure is reported to the member.
 */
export function useRemoveExpenseWithUndo() {
  const remove = useMutation(api.expenses.remove);
  const restore = useMutation(api.expenses.restore);

  return async (entry: {
    _id: Id<"expenses">;
    kind: "expense" | "settlement";
    label: string;
  }): Promise<boolean> => {
    let removedId: Id<"removedExpenses">;
    try {
      removedId = await remove({ expenseId: entry._id });
    } catch (error) {
      notifyError(error);
      return false;
    }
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
          void restore({ removedId }).catch(notifyError);
        },
      },
    });
    return true;
  };
}
