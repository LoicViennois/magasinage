import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useMutation } from "convex/react";
import {
  ArrowRightLeft,
  ChevronRight,
  Plus,
  Receipt,
  Settings,
} from "lucide-react";
import { api } from "#convex/_generated/api";
import type { CurrencyCode } from "#convex/lib/expenseMath";
import { EXPENSES_PAGE_SIZE, formatMinorAmount } from "#convex/lib/expenseMath";
import { RoutePending } from "#/components/app/route-status";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import type { Group } from "#/features/groups/members-panel";
import { SwipeRow } from "#/features/items/swipe-row";
import {
  useCachedQuery,
  useIsLive,
  useSessionPaginatedQuery,
} from "#/features/offline/queries";
import { useIsMobile } from "#/hooks/use-mobile";
import { locale, m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { ExpenseFormModal, ExpenseIconBadge } from "./expense-form";
import type { ExpenseEntry } from "./expense-form";
import { ExpenseDetailModal, SettlementFormModal } from "./expense-modals";

function memberDisplayName(name: string): string {
  return name.trim() || m.expenses.formerMember;
}

function formatSplitBadge(entry: ExpenseEntry, currency: CurrencyCode): string {
  if (entry.splitMode === "equal") {
    return m.expenses.equalPartsLabel;
  }
  if (entry.splitMode === "amount") {
    return entry.splits
      .filter((s) => s.amountMinor > 0)
      .map((s) => formatMinorAmount(s.amountMinor, currency, locale))
      .join(" / ");
  }
  return entry.splits
    .filter((s) => s.percentage > 0)
    .map((s) =>
      Number.isInteger(s.percentage)
        ? `${s.percentage}%`
        : `${s.percentage.toLocaleString(locale, { maximumFractionDigits: 2 })}%`,
    )
    .join("/");
}

/**
 * Shared group expenses ("Comptes"): compact clickable summary card (total +
 * personal balance -> opens the dedicated Reimbursements page), discrete gear
 * icon (-> Settings), and the interactive expense/reimbursement list below.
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
  const removeExpense = useMutation(api.expenses.remove);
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
    try {
      await removeExpense({ expenseId: entry._id });
      notifySuccess(
        entry.kind === "settlement"
          ? m.expenses.removedSettlement
          : m.expenses.removedExpense(entry.label),
      );
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <div className={cn("flex flex-col gap-5", isPhone && "pb-20")}>
      {/* Top bar: title + discrete settings gear icon (+ desktop Add button) */}
      <div className="flex items-center justify-between gap-2 pl-1">
        <h2 className="lettering text-2xl">{m.expenses.title}</h2>
        <div className="flex items-center gap-2">
          <Link
            to="/groups/$groupId/expenses-settings"
            params={{ groupId: group._id }}
            aria-label={m.expenses.settingsAriaLabel}
            title={m.expenses.settingsTitle}
            className={buttonVariants({
              variant: "outline",
              size: "icon",
              className: "size-10 shrink-0 rounded-full bg-card",
            })}
          >
            <Settings aria-hidden="true" className="size-5" />
          </Link>
          {!isPhone && (
            <Button
              size="sm"
              disabled={!live}
              onClick={() => setAddOpen(true)}
              className="h-10 rounded-full"
            >
              <Plus aria-hidden="true" />
              {m.expenses.addButton}
            </Button>
          )}
        </div>
      </div>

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
                        <ExpenseIconBadge />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{rowTitle}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {isSettlement
                            ? m.expenses.reimbursementEntrySubtitle
                            : `${m.expenses.paidBySummary(payerName)} · ${formatSplitBadge(entry, currency)}`}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 font-semibold tabular-nums",
                          isSettlement
                            ? "text-muted-foreground"
                            : "text-foreground",
                        )}
                      >
                        {amount}
                      </span>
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
