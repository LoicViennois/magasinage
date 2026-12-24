import { useMemo } from "react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { EXPENSES_PAGE_SIZE } from "#convex/lib/expenseMath";
import { usePendingChanges } from "#/features/offline/use-outbox";
import {
  useCachedPaginatedQuery,
  useCachedQuery,
} from "#/features/offline/queries";
import type { ExpenseEntry } from "./expense-form";
import { applyExpenseChanges, applyOverviewChanges } from "./pending";

/** Total, balances and reimbursements, waiting changes included (OFF-001). */
export function useExpenseOverview(groupId: Id<"groups">) {
  const saved = useCachedQuery(api.expenses.overview, { groupId });
  const { changes } = usePendingChanges(groupId);
  return useMemo(
    () => saved && applyOverviewChanges(saved, changes),
    [saved, changes],
  );
}

/** The group's expenses, waiting changes included (OFF-001). */
export function useExpenseEntries(
  groupId: Id<"groups">,
  kind?: ExpenseEntry["kind"],
) {
  const { results, status, loadMore } = useCachedPaginatedQuery(
    api.expenses.list,
    kind === undefined ? { groupId } : { groupId, kind },
    { initialNumItems: EXPENSES_PAGE_SIZE },
  );
  const { changes, ids } = usePendingChanges(groupId);
  const entries = useMemo(
    () => applyExpenseChanges(results, changes, ids, kind),
    [results, changes, ids, kind],
  );
  return { entries, status, loadMore };
}
