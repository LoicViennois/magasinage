import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useMutation } from "convex/react";
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  Receipt,
  Settings,
} from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { formatMinorAmount } from "#convex/lib/expenseMath";
import { PersonAvatar } from "#/components/app/person-avatar";
import { RoutePending } from "#/components/app/route-status";
import { Badge } from "#/components/ui/badge";
import { Button, buttonVariants } from "#/components/ui/button";
import { toast } from "#/components/ui/toast";
import type { Group } from "#/features/groups/members-panel";
import { SwipeRow } from "#/features/items/swipe-row";
import { useCachedQuery, useIsLive } from "#/features/offline/queries";
import { useIsMobile } from "#/hooks/use-mobile";
import { locale, m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { ExpenseFormModal, ExpenseIconBadge } from "./expense-form";
import type { ExpenseEntry } from "./expense-form";

function memberDisplayName(name: string): string {
  return name.trim() || m.expenses.formerMember;
}

function formatSplitBadge(entry: ExpenseEntry): string {
  if (entry.splitMode === "equal") {
    return m.expenses.equalPartsLabel;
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
 * Full-page tab panel for shared group expenses ("Comptes"):
 * total expenses, member balances, optimal reimbursement suggestions with
 * one-click validation, and the expense/reimbursement history.
 */
export function ExpensesPanel({ group }: { group: Group }) {
  const overview = useCachedQuery(api.expenses.overview, {
    groupId: group._id,
  });
  const me = useCachedQuery(api.users.me);
  const settle = useMutation(api.expenses.settle);
  const removeExpense = useMutation(api.expenses.remove);
  const isPhone = useIsMobile();
  const live = useIsLive();

  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseEntry | null>(null);
  const [settlingKey, setSettlingKey] = useState<string | null>(null);

  if (overview === undefined) {
    return <RoutePending />;
  }

  const currency = overview.currency;
  const expenseCount = overview.entries.filter(
    (entry) => entry.kind === "expense",
  ).length;

  const onValidateSettlement = async (transfer: {
    fromUserId: Id<"users">;
    fromName: string;
    toUserId: Id<"users">;
    toName: string;
    amountMinor: number;
  }) => {
    const key = `${transfer.fromUserId}->${transfer.toUserId}`;
    setSettlingKey(key);
    try {
      const settlementId = await settle({
        groupId: group._id,
        fromUserId: transfer.fromUserId,
        toUserId: transfer.toUserId,
        amountMinor: transfer.amountMinor,
      });
      const from = memberDisplayName(transfer.fromName);
      const to = memberDisplayName(transfer.toName);
      const formatted = formatMinorAmount(
        transfer.amountMinor,
        currency,
        locale,
      );
      let undone = false;
      const toastId = toast.add({
        title: m.expenses.settlementRecorded(from, to, formatted),
        type: "success",
        timeout: 6000,
        actionProps: {
          children: m.items.undo,
          onClick: () => {
            if (undone) return;
            undone = true;
            toast.close(toastId);
            void removeExpense({ expenseId: settlementId }).catch(notifyError);
          },
        },
      });
    } catch (error) {
      notifyError(error);
    } finally {
      setSettlingKey(null);
    }
  };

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
    <div className={cn("flex flex-col gap-6", isPhone && "pb-20")}>
      {/* Summary & Balances */}
      <section aria-labelledby="expenses-summary-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2 pl-1">
          <h2 id="expenses-summary-heading" className="lettering text-2xl">
            {m.expenses.title}
          </h2>
          <div className="flex items-center gap-2">
            <Link
              to="/groups/$groupId/expenses-settings"
              params={{ groupId: group._id }}
              aria-label={m.expenses.settingsAriaLabel}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Settings aria-hidden="true" className="size-4" />
              {m.expenses.settingsButton}
            </Link>
            {!isPhone && (
              <Button
                size="sm"
                disabled={!live}
                onClick={() => setAddOpen(true)}
              >
                <Plus aria-hidden="true" />
                {m.expenses.addButton}
              </Button>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border bg-card">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-dashed px-5 py-4">
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {m.expenses.totalExpenses}
              </p>
              <p className="mt-1 lettering text-3xl leading-none tabular-nums">
                {formatMinorAmount(
                  overview.totalExpensesMinor,
                  currency,
                  locale,
                )}
              </p>
            </div>
            <Badge variant="sticker">
              {m.expenses.expenseCount(expenseCount)}
            </Badge>
          </div>

          <ul
            aria-label={m.expenses.balancesHeading}
            className="divide-y divide-dashed"
          >
            {overview.balances.map((member) => {
              const name = memberDisplayName(member.name);
              const isMe = member.userId === me?._id;
              const formatted = formatMinorAmount(
                Math.abs(member.balanceMinor),
                currency,
                locale,
              );
              const signedAmount =
                member.balanceMinor > 0
                  ? `+${formatted}`
                  : member.balanceMinor < 0
                    ? `−${formatted}`
                    : formatMinorAmount(0, currency, locale);
              return (
                <li
                  key={member.userId}
                  className="flex min-h-14 items-center gap-3 px-4 py-2.5"
                >
                  <PersonAvatar
                    name={name}
                    image={member.image}
                    className="size-9"
                  />
                  <span className="min-w-0 flex-1 truncate font-semibold">
                    {name} {isMe && m.groups.you}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 font-semibold tabular-nums",
                      member.balanceMinor > 0 && "text-primary",
                      member.balanceMinor < 0 && "text-destructive",
                      member.balanceMinor === 0 && "text-muted-foreground",
                    )}
                  >
                    {signedAmount}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Optimal Reimbursements */}
      {(overview.settlements.length > 0 || overview.entries.length > 0) && (
        <section aria-labelledby="settlements-heading" className="space-y-3">
          <h3 id="settlements-heading" className="pl-1 lettering text-2xl">
            {m.expenses.settlementsHeading}
          </h3>
          {overview.settlements.length === 0 ? (
            <p className="flex min-h-14 items-center gap-3 rounded-3xl border bg-card px-5 py-3 text-sm font-medium text-primary">
              <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
              {m.expenses.allSettled}
            </p>
          ) : (
            <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
              {overview.settlements.map((transfer) => {
                const from = memberDisplayName(transfer.fromName);
                const to = memberDisplayName(transfer.toName);
                const amount = formatMinorAmount(
                  transfer.amountMinor,
                  currency,
                  locale,
                );
                const key = `${transfer.fromUserId}->${transfer.toUserId}`;
                return (
                  <li
                    key={key}
                    className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground"
                      >
                        <ArrowRight className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {m.expenses.owesTo(from, to)}
                        </p>
                        <p className="text-sm font-bold text-primary tabular-nums">
                          {amount}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      disabled={!live || settlingKey === key}
                      aria-label={m.expenses.validateSettlementLabel(
                        from,
                        to,
                        amount,
                      )}
                      onClick={() => void onValidateSettlement(transfer)}
                    >
                      <Check aria-hidden="true" />
                      {m.expenses.validateSettlement}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Expenses & Reimbursements History */}
      <section aria-labelledby="expenses-history-heading" className="space-y-3">
        <h3 id="expenses-history-heading" className="pl-1 lettering text-2xl">
          {m.expenses.historyHeading}
        </h3>
        {overview.entries.length === 0 ? (
          <p className="flex min-h-14 items-center gap-4 rounded-3xl border border-dashed border-input px-5 text-[1.0625rem] text-muted-foreground">
            <Receipt aria-hidden="true" className="size-6 shrink-0" />
            {m.expenses.empty}
          </p>
        ) : (
          <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
            {overview.entries.map((entry) => {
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
                  innerClassName="min-h-16 justify-between gap-3 py-2.5 pr-3 pl-4"
                  surface="bg-card"
                  removeLabel={m.expenses.removeExpense(rowTitle)}
                  onRemove={() => void onRemoveEntry(entry)}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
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
                          : `${m.expenses.paidBySummary(payerName)} · ${formatSplitBadge(entry)}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span
                      className={cn(
                        "font-semibold tabular-nums",
                        isSettlement
                          ? "text-muted-foreground"
                          : "text-foreground",
                      )}
                    >
                      {amount}
                    </span>
                    {!isSettlement && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={!live}
                        aria-label={m.expenses.editExpense(entry.label)}
                        onClick={() => setEditing(entry)}
                      >
                        <Pencil aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </SwipeRow>
              );
            })}
          </ul>
        )}
      </section>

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
    </div>
  );
}
