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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { toast } from "#/components/ui/toast";
import type { Group } from "#/features/groups/members-panel";
import { SwipeRow } from "#/features/items/swipe-row";
import { useCachedQuery, useIsLive } from "#/features/offline/queries";
import { useIsMobile } from "#/hooks/use-mobile";
import { locale, m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { ExpenseFormModal, ExpenseIconBadge } from "./expense-form";
import type { ExpenseEntry } from "./expense-form";

export type ExpenseView = "expenses" | "reimbursements";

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
 * Shared group expenses ("Comptes"), split into two focused views via a
 * segmented pill control ("Dépenses" | "Remboursements") plus a discrete
 * gear icon linking to the dedicated expense settings page.
 */
export function ExpensesPanel({
  group,
  view,
  onViewChange,
}: {
  group: Group;
  view: ExpenseView;
  onViewChange: (view: ExpenseView) => void;
}) {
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
  const pendingSettlements = overview.settlements.length;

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
    <Tabs
      value={view}
      onValueChange={(next) => onViewChange(next as ExpenseView)}
      className={cn("flex flex-col gap-5", isPhone && "pb-20")}
    >
      {/* Compact top bar: segmented 2-view pill + discrete gear settings icon */}
      <div className="flex items-center gap-2">
        <TabsList
          aria-label={m.expenses.sectionsNav}
          className="h-11 min-w-0 flex-1 rounded-full border bg-card p-1"
        >
          <TabsTrigger
            value="expenses"
            className="h-full rounded-full text-sm font-semibold text-muted-foreground data-active:bg-citron data-active:text-citron-foreground data-active:shadow-none dark:data-active:bg-citron dark:data-active:text-citron-foreground"
          >
            {m.expenses.expensesSubTab}
          </TabsTrigger>
          <TabsTrigger
            value="reimbursements"
            className="h-full gap-1.5 rounded-full text-sm font-semibold text-muted-foreground data-active:bg-citron data-active:text-citron-foreground data-active:shadow-none dark:data-active:bg-citron dark:data-active:text-citron-foreground"
          >
            <span>{m.expenses.reimbursementsSubTab}</span>
            {pendingSettlements > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[0.7rem] leading-none font-bold text-primary-foreground tabular-nums">
                {pendingSettlements}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <Link
          to="/groups/$groupId/expenses-settings"
          params={{ groupId: group._id }}
          aria-label={m.expenses.settingsAriaLabel}
          title={m.expenses.settingsTitle}
          className={buttonVariants({
            variant: "outline",
            size: "icon",
            className: "size-11 shrink-0 rounded-full bg-card",
          })}
        >
          <Settings aria-hidden="true" className="size-5" />
        </Link>

        {!isPhone && (
          <Button
            size="default"
            disabled={!live}
            onClick={() => setAddOpen(true)}
            className="h-11 shrink-0 rounded-full"
          >
            <Plus aria-hidden="true" />
            {m.expenses.addButton}
          </Button>
        )}
      </div>

      {/* View 1: Expenses (compact total strip + expense list) */}
      <TabsContent value="expenses" className="flex flex-col gap-4">
        <section
          aria-label={m.expenses.totalExpenses}
          className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border bg-card px-5 py-3.5"
        >
          <div>
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {m.expenses.totalExpenses}
            </p>
            <p className="mt-0.5 lettering text-2xl leading-none tabular-nums">
              {formatMinorAmount(overview.totalExpensesMinor, currency, locale)}
            </p>
          </div>
          <Badge variant="sticker">
            {m.expenses.expenseCount(expenseCount)}
          </Badge>
        </section>

        <section aria-label={m.expenses.historyHeading} className="space-y-3">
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
      </TabsContent>

      {/* View 2: Reimbursements (optimal transfers + member balances) */}
      <TabsContent value="reimbursements" className="flex flex-col gap-6">
        <section aria-labelledby="settlements-heading" className="space-y-3">
          <h2 id="settlements-heading" className="pl-1 lettering text-2xl">
            {m.expenses.settlementsHeading}
          </h2>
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

        <section aria-labelledby="balances-heading" className="space-y-3">
          <h2 id="balances-heading" className="pl-1 lettering text-2xl">
            {m.expenses.balancesHeading}
          </h2>
          <ul
            aria-label={m.expenses.balancesHeading}
            className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card"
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
        </section>
      </TabsContent>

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
    </Tabs>
  );
}
