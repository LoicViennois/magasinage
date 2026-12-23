import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowRightLeft, ChevronRight, Plus, Receipt } from "lucide-react";
import { api } from "#convex/_generated/api";
import { EXPENSES_PAGE_SIZE, formatMinorAmount } from "#convex/lib/expenseMath";
import { RoutePending } from "#/components/app/route-status";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import type { Group } from "#/features/groups/members-panel";
import { SwipeRow } from "#/features/items/swipe-row";
import {
  useCachedQuery,
  useIsLive,
  useSessionPaginatedQuery,
} from "#/features/offline/queries";
import { useIsMobile } from "#/hooks/use-mobile";
import { locale, m } from "#/i18n";
import { colorOfMember, memberColorStyle } from "#/lib/member-colors";
import { ExpenseFormModal, ExpenseIconBadge } from "./expense-form";
import { useRemoveExpenseWithUndo } from "./use-remove-expense";
import type { ExpenseEntry } from "./expense-form";
import { ExpenseDetailModal, SettlementFormModal } from "./expense-modals";

function memberDisplayName(name: string): string {
  return name.trim() || m.expenses.formerMember;
}

function formatEntryDate(timestamp: number): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
    new Date(timestamp),
  );
}

/**
 * Shared group expenses ("Comptes"): compact clickable summary card (total +
 * personal balance -> opens the dedicated Reimbursements page), followed by
 * the interactive expense/reimbursement list (with the desktop Add button).
 */
export function ExpensesPanel({ group }: { group: Group }) {
  const overview = useCachedQuery(api.expenses.overview, {
    groupId: group._id,
  });
  const {
    results: entries,
    status: entriesStatus,
    loadMore,
  } = useSessionPaginatedQuery(
    api.expenses.list,
    { groupId: group._id },
    { initialNumItems: EXPENSES_PAGE_SIZE },
  );
  const me = useCachedQuery(api.users.me);
  const removeWithUndo = useRemoveExpenseWithUndo();
  const isPhone = useIsMobile();
  const live = useIsLive();

  const [addOpen, setAddOpen] = useState(false);
  const [viewing, setViewing] = useState<ExpenseEntry | null>(null);
  const [editing, setEditing] = useState<ExpenseEntry | null>(null);
  const [editingSettlement, setEditingSettlement] =
    useState<ExpenseEntry | null>(null);

  if (overview === undefined) {
    return <RoutePending />;
  }

  const currency = overview.currency;
  const pendingSettlements = overview.settlements.length;
  const myBalanceMinor =
    overview.balances.find((b) => b.userId === me?._id)?.balanceMinor ?? 0;

  const myBalanceHeadline =
    myBalanceMinor < 0
      ? m.expenses.youOwe(
          formatMinorAmount(Math.abs(myBalanceMinor), currency, locale),
        )
      : myBalanceMinor > 0
        ? m.expenses.owedToYou(
            formatMinorAmount(myBalanceMinor, currency, locale),
          )
        : pendingSettlements === 0 && overview.entryCount > 0
          ? m.expenses.allSettled
          : m.expenses.youAreSettled;

  const onRemoveEntry = async (entry: ExpenseEntry) => {
    await removeWithUndo(entry);
  };

  return (
    <div className={cn("flex flex-col gap-5", isPhone && "pb-20")}>
      {!isPhone && (
        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={!live}
            onClick={() => setAddOpen(true)}
            className="h-10 rounded-full"
          >
            <Plus aria-hidden="true" />
            {m.expenses.addButton}
          </Button>
        </div>
      )}

      {/* Compact clickable summary card -> dedicated Reimbursements page */}
      <Link
        to="/groups/$groupId/reimbursements"
        params={{ groupId: group._id }}
        className="group flex items-center justify-between gap-3 rounded-3xl border bg-card px-5 py-4 transition-colors outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div className="min-w-0 space-y-1">
          <p className="text-base leading-snug font-semibold text-foreground tabular-nums">
            <span className="text-muted-foreground font-medium">
              {m.expenses.totalExpenses} :{" "}
            </span>
            {formatMinorAmount(overview.totalExpensesMinor, currency, locale)}
          </p>
          <p
            className={cn(
              "text-base leading-snug font-bold tabular-nums",
              myBalanceMinor > 0 && "text-primary",
              myBalanceMinor < 0 && "text-destructive",
              myBalanceMinor === 0 &&
                pendingSettlements === 0 &&
                overview.entryCount > 0 &&
                "text-primary",
              myBalanceMinor === 0 &&
                (pendingSettlements > 0 || overview.entryCount === 0) &&
                "text-muted-foreground",
            )}
          >
            {myBalanceHeadline}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {pendingSettlements > 0 && (
            <Badge variant="sticker">
              {m.expenses.pendingReimbursementsCount(pendingSettlements)}
            </Badge>
          )}
          <span className="sr-only">
            {m.expenses.openReimbursementsAriaLabel}
          </span>
          <ChevronRight
            aria-hidden="true"
            className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          />
        </div>
      </Link>

      {/* Expense list */}
      <section aria-label={m.expenses.historyHeading} className="space-y-3">
        {entries.length === 0 && entriesStatus !== "LoadingFirstPage" ? (
          <p className="flex min-h-14 items-center gap-4 rounded-3xl border border-dashed border-input px-5 text-[1.0625rem] text-muted-foreground">
            <Receipt aria-hidden="true" className="size-6 shrink-0" />
            {m.expenses.empty}
          </p>
        ) : entries.length > 0 ? (
          <>
            <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
              {entries.map((entry) => {
                const amount = formatMinorAmount(
                  entry.amountMinor,
                  currency,
                  locale,
                );
                const payerName = memberDisplayName(entry.paidByName);
                const isSettlement = entry.kind === "settlement";
                const toName = isSettlement
                  ? memberDisplayName(entry.splits[0]?.name ?? "")
                  : "";
                const rowTitle = isSettlement
                  ? m.expenses.reimbursementEntryTitle(payerName, toName)
                  : entry.label;

                return (
                  <SwipeRow
                    key={entry._id}
                    innerClassName="min-h-16 justify-between gap-2 py-2 px-4"
                    surface="bg-card"
                    editLabel={
                      isSettlement
                        ? m.expenses.editSettlement(rowTitle)
                        : m.expenses.editExpense(rowTitle)
                    }
                    onEdit={() =>
                      isSettlement
                        ? setEditingSettlement(entry)
                        : setEditing(entry)
                    }
                    removeLabel={m.expenses.removeExpense(rowTitle)}
                    onRemove={() => void onRemoveEntry(entry)}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isSettlement) {
                          setEditingSettlement(entry);
                        } else {
                          setViewing(entry);
                        }
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <span className="sr-only">
                        {isSettlement
                          ? m.expenses.editSettlement(rowTitle)
                          : m.expenses.viewExpenseDetail(rowTitle)}
                      </span>
                      {isSettlement ? (
                        <span
                          aria-hidden="true"
                          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
                        >
                          <ArrowRightLeft className="size-5" />
                        </span>
                      ) : (
                        <ExpenseIconBadge emoji={entry.emoji} />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{rowTitle}</p>
                        {isSettlement ? (
                          <p className="truncate text-xs text-muted-foreground">
                            {m.expenses.reimbursementEntrySubtitle}
                          </p>
                        ) : (
                          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="shrink-0">
                              {m.expenses.paidByField}
                            </span>
                            <span
                              className={cn(
                                "min-w-0 truncate rounded-full px-2 py-0.5 font-semibold",
                                memberColorStyle(
                                  colorOfMember(group.members, entry.paidBy),
                                ).avatar,
                              )}
                            >
                              {payerName}
                            </span>
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        <span
                          className={cn(
                            "font-semibold font-digits",
                            isSettlement
                              ? "text-muted-foreground"
                              : "text-foreground",
                          )}
                        >
                          {amount}
                        </span>
                        <time
                          dateTime={new Date(entry.paidAt).toISOString()}
                          className="text-xs text-muted-foreground"
                        >
                          {formatEntryDate(entry.paidAt)}
                        </time>
                      </div>
                    </button>
                  </SwipeRow>
                );
              })}
            </ul>
            {entriesStatus === "CanLoadMore" && (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => loadMore(EXPENSES_PAGE_SIZE)}
              >
                {m.expenses.loadMore}
              </Button>
            )}
          </>
        ) : null}
      </section>

      <ExpenseDetailModal
        expense={viewing}
        group={group}
        currency={currency}
        open={viewing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setViewing(null);
          }
        }}
        onEdit={(entry) => setEditing(entry)}
        onDelete={onRemoveEntry}
      />
      <ExpenseFormModal
        group={group}
        open={addOpen}
        onOpenChange={setAddOpen}
      />
      <ExpenseFormModal
        group={group}
        editingExpense={editing ?? undefined}
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null);
          }
        }}
      />
      <SettlementFormModal
        settlement={editingSettlement}
        group={group}
        currency={currency}
        open={editingSettlement !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditingSettlement(null);
          }
        }}
      />
    </div>
  );
}
