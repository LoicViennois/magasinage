import { useState } from "react";
import { cn } from "cn";
import { ArrowRightLeft, Check, CheckCircle2, Pencil } from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { EXPENSES_PAGE_SIZE, formatMinorAmount } from "#convex/lib/expenseMath";
import { PersonAvatar } from "#/components/app/person-avatar";
import { RoutePending } from "#/components/app/route-status";
import { Button } from "#/components/ui/button";
import { toast } from "#/components/ui/toast";
import type { Group } from "#/features/groups/members-panel";
import { colorOfMember } from "#/lib/member-colors";
import { SwipeRow } from "#/features/items/swipe-row";
import { outbox } from "#/features/offline/outbox";
import { useCachedQuery } from "#/features/offline/queries";
import { useCanChange, useMakeChange } from "#/features/offline/use-outbox";
import { locale, m } from "#/i18n";
import { previewSettlement } from "./pending";
import { useExpenseEntries, useExpenseOverview } from "./use-expenses";
import { useRemoveExpenseWithUndo } from "./use-remove-expense";
import type { ExpenseEntry } from "./expense-form";
import { SettlementFormModal } from "./expense-modals";

function memberDisplayName(name: string): string {
  return name.trim() || m.expenses.formerMember;
}

/**
 * Dedicated Reimbursements page: shows optimal reimbursement suggestions with
 * full unwrapped member names and one-tap validation, member net balances, and
 * editable validated reimbursement history.
 */
export function ReimbursementsPanel({ group }: { group: Group }) {
  const overview = useExpenseOverview(group._id);
  const {
    entries: completedSettlements,
    status: settlementsStatus,
    loadMore,
  } = useExpenseEntries(group._id, "settlement");
  const me = useCachedQuery(api.users.me);
  const makeChange = useMakeChange(group._id);
  const removeWithUndo = useRemoveExpenseWithUndo(
    group._id,
    overview?.currency,
  );
  const canChange = useCanChange();

  const [editingSettlement, setEditingSettlement] =
    useState<ExpenseEntry | null>(null);

  if (overview === undefined) {
    return <RoutePending />;
  }

  const currency = overview.currency;

  const onValidateSettlement = (
    transfer: NonNullable<typeof overview>["settlements"][number],
  ) => {
    const { fromUserId, toUserId, amountMinor } = transfer;
    const from = memberDisplayName(transfer.fromName);
    const to = memberDisplayName(transfer.toName);
    const formatted = formatMinorAmount(amountMinor, currency, locale);
    const title = m.expenses.reimbursementEntryTitle(from, to);
    const paidAt = Date.now();
    const preview = (id: string) =>
      previewSettlement({
        id,
        at: paidAt,
        names: new Map([
          [fromUserId, transfer.fromName],
          [toUserId, transfer.toName],
        ]),
        fromUserId,
        toUserId,
        amountMinor,
      });
    const changeId = makeChange(
      "expenses.settle",
      { groupId: group._id, fromUserId, toUserId, amountMinor, paidAt },
      m.offline.changes.settle(title, formatted),
      (id) => ({ before: null, after: preview(id) }),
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
          // Not sent yet, it is simply forgotten.
          if (!outbox.cancel(changeId)) {
            makeChange(
              "expenses.remove",
              {
                expenseId: changeId as Id<"expenses">,
                baseVersion: changeId,
              },
              m.offline.changes.removeExpense(title, formatted),
              () => ({ before: preview(changeId), after: null }),
            );
          }
        },
      },
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Suggested optimal reimbursements */}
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
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm leading-snug font-semibold break-words sm:text-base">
                      <span>{from}</span>
                      <span
                        aria-hidden="true"
                        className="mx-1.5 text-muted-foreground"
                      >
                        →
                      </span>
                      <span>{to}</span>
                    </p>
                    <p className="text-base font-bold text-primary font-digits">
                      {amount}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    className="shrink-0"
                    disabled={!canChange}
                    aria-label={m.expenses.validateSettlementLabel(
                      from,
                      to,
                      amount,
                    )}
                    onClick={() => onValidateSettlement(transfer)}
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

      {/* Member net balances */}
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
                  color={colorOfMember(group.members, member.userId)}
                  className="size-9"
                />
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {name} {isMe && m.groups.you}
                </span>
                <span
                  className={cn(
                    "shrink-0 font-semibold font-digits",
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

      {/* Completed reimbursements (editable & deletable) */}
      {completedSettlements.length > 0 && (
        <section
          aria-labelledby="completed-settlements-heading"
          className="space-y-3"
        >
          <h2
            id="completed-settlements-heading"
            className="pl-1 lettering text-2xl"
          >
            {m.expenses.completedSettlementsHeading}
          </h2>
          <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
            {completedSettlements.map((entry) => {
              const from = memberDisplayName(entry.paidByName);
              const to = memberDisplayName(entry.splits[0]?.name ?? "");
              const title = m.expenses.reimbursementEntryTitle(from, to);
              const amount = formatMinorAmount(
                entry.amountMinor,
                currency,
                locale,
              );
              return (
                <SwipeRow
                  key={entry.clientId ?? entry._id}
                  innerClassName="min-h-14 justify-between gap-2 py-2 pr-3 pl-4"
                  surface="bg-card"
                  removeLabel={m.expenses.removeExpense(title)}
                  disabled={!canChange}
                  onRemove={() => removeWithUndo(entry)}
                >
                  <button
                    type="button"
                    onClick={() => setEditingSettlement(entry)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="sr-only">
                      {m.expenses.editSettlement(title)}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
                    >
                      <ArrowRightLeft className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold break-words">{title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {m.expenses.reimbursementEntrySubtitle}
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold text-muted-foreground font-digits">
                      {amount}
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={!canChange}
                    aria-label={m.expenses.editSettlement(title)}
                    onClick={() => setEditingSettlement(entry)}
                  >
                    <Pencil aria-hidden="true" />
                  </Button>
                </SwipeRow>
              );
            })}
          </ul>
          {settlementsStatus === "CanLoadMore" && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => loadMore(EXPENSES_PAGE_SIZE)}
            >
              {m.expenses.loadMore}
            </Button>
          )}
        </section>
      )}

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
