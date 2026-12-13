import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { useMutation } from "convex/react";
import { Calendar, Check, Pencil, Trash2 } from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import {
  currencySymbol,
  formatEditableAmount,
  formatMinorAmount,
  parseAmountToMinor,
} from "#convex/lib/expenseMath";
import type { CurrencyCode } from "#convex/lib/expenseMath";
import { PersonAvatar } from "#/components/app/person-avatar";
import { Button } from "#/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "#/components/ui/drawer";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select";
import type { Group } from "#/features/groups/members-panel";
import { useIsLive } from "#/features/offline/queries";
import { useIsMobile } from "#/hooks/use-mobile";
import { locale, m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { ExpenseIconBadge } from "./expense-form";
import type { ExpenseEntry } from "./expense-form";

export const SPLIT_SLICE_STYLES = [
  {
    bar: "bg-primary",
    avatar: "bg-primary text-primary-foreground",
  },
  {
    bar: "bg-citron",
    avatar: "bg-citron text-citron-foreground",
  },
  {
    bar: "bg-chart-3",
    avatar: "bg-chart-3 text-white dark:text-primary-foreground",
  },
  {
    bar: "bg-chart-4",
    avatar: "bg-chart-4 text-white dark:text-primary-foreground",
  },
  {
    bar: "bg-chart-5",
    avatar: "bg-chart-5 text-white dark:text-primary-foreground",
  },
] as const;

export function SplitBar({
  rows,
}: {
  rows: ReadonlyArray<{ userId: string; percentage: number }>;
}) {
  const totalPct = rows.reduce(
    (sum, r) => sum + (r.percentage > 0 ? r.percentage : 0),
    0,
  );
  if (totalPct <= 0) return null;

  return (
    <div
      aria-hidden="true"
      className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
    >
      {rows.map((row, index) =>
        row.percentage > 0 ? (
          <div
            key={row.userId}
            style={{ width: `${(row.percentage / totalPct) * 100}%` }}
            className={cn(
              "h-full transition-[width] duration-200 first:rounded-l-full last:rounded-r-full",
              SPLIT_SLICE_STYLES[index % SPLIT_SLICE_STYLES.length].bar,
            )}
          />
        ) : null,
      )}
    </div>
  );
}

function formatPct(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toLocaleString(locale, { maximumFractionDigits: 2 });
}

export type SplitVisualRow = {
  userId: Id<"users">;
  name: string;
  image?: string;
  percentage: number;
  amountMinor?: number;
};

/**
 * Visual breakdown of an expense split: a proportional segmented bar on top
 * and one clear row per member underneath with color-matched avatar,
 * percentage, and amount.
 */
export function SplitVisualization({
  rows,
  currency,
  className,
}: {
  rows: ReadonlyArray<SplitVisualRow>;
  currency: CurrencyCode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-3", className)}>
      <SplitBar rows={rows} />

      <ul className="divide-y divide-dashed rounded-2xl border bg-card">
        {rows.map((row, index) => {
          const isZero =
            row.amountMinor !== undefined
              ? row.amountMinor === 0
              : row.percentage === 0;
          return (
            <li
              key={row.userId}
              className={cn(
                "flex items-center justify-between gap-3 px-3.5 py-2.5",
                isZero && "opacity-55",
              )}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <PersonAvatar
                  name={row.name}
                  image={row.image}
                  className="size-7 text-[0.7rem]"
                  fallbackClassName={
                    !isZero
                      ? SPLIT_SLICE_STYLES[index % SPLIT_SLICE_STYLES.length]
                          .avatar
                      : "bg-muted text-muted-foreground"
                  }
                />
                <span className="truncate text-sm font-medium">{row.name}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2.5 tabular-nums">
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                  {formatPct(row.percentage)} %
                </span>
                {row.amountMinor !== undefined && (
                  <span className="min-w-18 text-right text-sm font-semibold text-foreground">
                    {formatMinorAmount(row.amountMinor, currency, locale)}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Read-only expense detail modal (Drawer on phone, Dialog on desktop) opened
 * when tapping an expense row. Offers direct Edit and Delete actions.
 */
export function ExpenseDetailModal({
  expense,
  group,
  currency,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: {
  expense: ExpenseEntry | null;
  group: Group;
  currency: CurrencyCode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (expense: ExpenseEntry) => void;
  onDelete: (expense: ExpenseEntry) => Promise<void>;
}) {
  const isPhone = useIsMobile();
  const live = useIsLive();
  const [deleting, setDeleting] = useState(false);
  const lastExpenseRef = useRef<ExpenseEntry | null>(null);
  if (expense) {
    lastExpenseRef.current = expense;
  }
  const displayed = expense ?? lastExpenseRef.current;

  const memberImageById = useMemo(
    () => new Map(group.members.map((member) => [member.userId, member.image])),
    [group.members],
  );

  const body = displayed
    ? (() => {
        const payerName =
          displayed.paidByName.trim() || m.expenses.formerMember;
        const formattedDate = new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
        }).format(new Date(displayed.paidAt));

        const splitRows: Array<SplitVisualRow> = displayed.splits.map((s) => ({
          userId: s.userId,
          name: s.name.trim() || m.expenses.formerMember,
          image: memberImageById.get(s.userId),
          percentage: s.percentage,
          amountMinor: s.amountMinor,
        }));

        const handleDelete = async () => {
          setDeleting(true);
          try {
            await onDelete(displayed);
            onOpenChange(false);
          } finally {
            setDeleting(false);
          }
        };

        return (
          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-3.5 rounded-2xl border bg-muted/40 p-4">
              <ExpenseIconBadge className="size-12" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold">{displayed.label}</p>
                <p className="font-digits text-2xl leading-tight font-bold text-emerald-text">
                  {formatMinorAmount(displayed.amountMinor, currency, locale)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 rounded-2xl border bg-card px-4 py-3 text-sm sm:grid-cols-2">
              <div className="flex items-center gap-2.5">
                <PersonAvatar
                  name={payerName}
                  image={memberImageById.get(displayed.paidBy)}
                  className="size-7 text-[0.7rem]"
                />
                <span className="truncate font-medium">
                  {m.expenses.paidBySummary(payerName)}
                </span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground sm:justify-end">
                <Calendar aria-hidden="true" className="size-4 shrink-0" />
                <span>{m.expenses.paidOn(formattedDate)}</span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="pl-1 text-sm font-semibold">
                {m.expenses.splitBreakdownHeading}
              </p>
              <SplitVisualization rows={splitRows} currency={currency} />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Button
                type="button"
                className="flex-1"
                disabled={!live || deleting}
                onClick={() => {
                  onOpenChange(false);
                  onEdit(displayed);
                }}
              >
                <Pencil aria-hidden="true" />
                {m.expenses.editButton}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!live || deleting}
                aria-label={m.expenses.removeExpense(displayed.label)}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => void handleDelete()}
              >
                <Trash2 aria-hidden="true" />
                {m.common.delete}
              </Button>
            </div>
          </div>
        );
      })()
    : null;

  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
        <DrawerContent fullHeight className="pb-[env(safe-area-inset-bottom)]">
          <DrawerHeader className="flex-row items-center justify-between gap-3 pb-2 text-left!">
            <DrawerTitle className="lettering text-2xl">
              {m.expenses.detailTitle}
            </DrawerTitle>
            <DrawerClose render={<Button variant="ghost" size="sm" />}>
              {m.common.done}
            </DrawerClose>
          </DrawerHeader>
          <div className="flex-1 overflow-y-auto px-4 pt-2 pb-6">{body}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="lettering text-2xl">
            {m.expenses.detailTitle}
          </DialogTitle>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Responsive Drawer (phone) / Dialog (desktop) for editing a validated
 * reimbursement (sender, recipient, amount) or deleting it.
 */
export function SettlementFormModal({
  settlement,
  group,
  currency,
  open,
  onOpenChange,
}: {
  settlement: ExpenseEntry | null;
  group: Group;
  currency: CurrencyCode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const isPhone = useIsMobile();
  const lastSettlementRef = useRef<ExpenseEntry | null>(null);
  if (settlement) {
    lastSettlementRef.current = settlement;
  }
  const displayed = settlement ?? lastSettlementRef.current;

  const form = displayed ? (
    <EditSettlementForm
      key={displayed._id}
      settlement={displayed}
      group={group}
      currency={currency}
      onDone={() => onOpenChange(false)}
    />
  ) : null;

  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
        <DrawerContent fullHeight className="pb-[env(safe-area-inset-bottom)]">
          <DrawerHeader className="flex-row items-center justify-between gap-3 pb-2 text-left!">
            <DrawerTitle className="lettering text-2xl">
              {m.expenses.editSettlementTitle}
            </DrawerTitle>
            <DrawerClose render={<Button variant="ghost" size="sm" />}>
              {m.common.cancel}
            </DrawerClose>
          </DrawerHeader>
          <div className="flex-1 overflow-y-auto px-4 pt-2 pb-6">{form}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="lettering text-2xl">
            {m.expenses.editSettlementTitle}
          </DialogTitle>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}

function EditSettlementForm({
  settlement,
  group,
  currency,
  onDone,
}: {
  settlement: ExpenseEntry;
  group: Group;
  currency: CurrencyCode;
  onDone: () => void;
}) {
  const updateSettlement = useMutation(api.expenses.updateSettlement);
  const removeExpense = useMutation(api.expenses.remove);
  const live = useIsLive();

  const fromId = useId();
  const fromLabelId = useId();
  const toId = useId();
  const toLabelId = useId();
  const amountId = useId();
  const amountRef = useRef<HTMLInputElement>(null);

  const participants = useMemo(() => {
    const map = new Map<Id<"users">, { name: string; image?: string }>();
    for (const member of group.members) {
      map.set(member.userId, { name: member.name, image: member.image });
    }
    if (!map.has(settlement.paidBy)) {
      map.set(settlement.paidBy, {
        name: settlement.paidByName.trim() || m.expenses.formerMember,
      });
    }
    const recipient = settlement.splits.at(0);
    if (recipient && !map.has(recipient.userId)) {
      map.set(recipient.userId, {
        name: recipient.name.trim() || m.expenses.formerMember,
      });
    }
    return [...map.entries()].map(([userId, profile]) => ({
      userId,
      name: profile.name,
      image: profile.image,
    }));
  }, [group.members, settlement]);

  const [fromUserId, setFromUserId] = useState<Id<"users">>(settlement.paidBy);
  const [toUserId, setToUserId] = useState<Id<"users">>(
    settlement.splits[0]?.userId ?? group.members[0]?.userId,
  );
  const [amountText, setAmountText] = useState(() =>
    formatEditableAmount(settlement.amountMinor, locale),
  );
  const [amountError, setAmountError] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    amountRef.current?.focus();
  }, []);

  const symbol = currencySymbol(currency, locale);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const amountMinor = parseAmountToMinor(amountText);
    if (amountMinor === null) {
      setAmountError(m.expenses.amountInvalid);
      amountRef.current?.focus();
      return;
    }
    if (fromUserId === toUserId) {
      setMemberError(m.expenses.sameMemberError);
      return;
    }

    setPending(true);
    try {
      await updateSettlement({
        expenseId: settlement._id,
        fromUserId,
        toUserId,
        amountMinor,
      });
      onDone();
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  };

  const onDelete = async () => {
    setPending(true);
    try {
      await removeExpense({ expenseId: settlement._id });
      notifySuccess(m.expenses.removedSettlement);
      onDone();
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="flex flex-col gap-4"
    >
      <div className="space-y-1.5">
        <Label htmlFor={amountId}>{m.expenses.amountField}</Label>
        <div className="relative">
          <Input
            ref={amountRef}
            id={amountId}
            type="text"
            inputMode="decimal"
            value={amountText}
            onChange={(event) => {
              setAmountText(event.target.value);
              if (parseAmountToMinor(event.target.value) !== null) {
                setAmountError(null);
              }
            }}
            placeholder={m.expenses.amountPlaceholder}
            autoComplete="off"
            disabled={!live || pending}
            aria-invalid={amountError !== null || undefined}
            aria-describedby={amountError ? `${amountId}-error` : undefined}
            className="h-11 pr-14 tabular-nums"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm font-semibold text-muted-foreground"
          >
            {symbol}
          </span>
        </div>
        {amountError && (
          <p id={`${amountId}-error`} className="text-xs text-destructive">
            {amountError}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label id={fromLabelId} htmlFor={fromId}>
            {m.expenses.fromField}
          </Label>
          {(() => {
            const selectedFrom = participants.find(
              (p) => p.userId === fromUserId,
            );
            return (
              <Select
                value={fromUserId}
                onValueChange={(value) => {
                  if (value) {
                    setFromUserId(value);
                    setMemberError(null);
                  }
                }}
                disabled={!live || pending}
              >
                <SelectTrigger
                  id={fromId}
                  aria-labelledby={fromLabelId}
                  className="h-11! w-full rounded-xl px-3"
                >
                  <SelectValue>
                    {() =>
                      selectedFrom ? (
                        <span className="flex min-w-0 items-center gap-2.5">
                          <PersonAvatar
                            name={selectedFrom.name}
                            image={selectedFrom.image}
                            className="size-6 text-[0.65rem]"
                          />
                          <span className="truncate font-medium">
                            {selectedFrom.name}
                          </span>
                        </span>
                      ) : null
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  alignItemWithTrigger={false}
                  className="rounded-xl p-1"
                >
                  {participants.map((p) => (
                    <SelectItem
                      key={p.userId}
                      value={p.userId}
                      className="min-h-11 rounded-lg px-2.5 py-2"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <PersonAvatar
                          name={p.name}
                          image={p.image}
                          className="size-6 text-[0.65rem]"
                        />
                        <span className="truncate">{p.name}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            );
          })()}
        </div>

        <div className="space-y-1.5">
          <Label id={toLabelId} htmlFor={toId}>
            {m.expenses.toField}
          </Label>
          {(() => {
            const selectedTo = participants.find((p) => p.userId === toUserId);
            return (
              <Select
                value={toUserId}
                onValueChange={(value) => {
                  if (value) {
                    setToUserId(value);
                    setMemberError(null);
                  }
                }}
                disabled={!live || pending}
              >
                <SelectTrigger
                  id={toId}
                  aria-labelledby={toLabelId}
                  className="h-11! w-full rounded-xl px-3"
                >
                  <SelectValue>
                    {() =>
                      selectedTo ? (
                        <span className="flex min-w-0 items-center gap-2.5">
                          <PersonAvatar
                            name={selectedTo.name}
                            image={selectedTo.image}
                            className="size-6 text-[0.65rem]"
                          />
                          <span className="truncate font-medium">
                            {selectedTo.name}
                          </span>
                        </span>
                      ) : null
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  alignItemWithTrigger={false}
                  className="rounded-xl p-1"
                >
                  {participants.map((p) => (
                    <SelectItem
                      key={p.userId}
                      value={p.userId}
                      className="min-h-11 rounded-lg px-2.5 py-2"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <PersonAvatar
                          name={p.name}
                          image={p.image}
                          className="size-6 text-[0.65rem]"
                        />
                        <span className="truncate">{p.name}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            );
          })()}
        </div>
      </div>

      {memberError && <p className="text-xs text-destructive">{memberError}</p>}

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" className="flex-1" disabled={!live || pending}>
          <Check aria-hidden="true" />
          {m.common.save}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!live || pending}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => void onDelete()}
        >
          <Trash2 aria-hidden="true" />
          {m.common.delete}
        </Button>
      </div>
    </form>
  );
}
