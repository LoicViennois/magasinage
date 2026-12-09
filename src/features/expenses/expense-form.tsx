import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  Check,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import {
  currencySymbol,
  equalPercentages,
  formatEditableAmount,
  formatMinorAmount,
  parseAmountToMinor,
  splitAmountMinor,
} from "#convex/lib/expenseMath";
import type { CurrencyCode, SplitMode } from "#convex/lib/expenseMath";
import { normalizeItemName } from "#convex/lib/itemText";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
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
  NativeSelect,
  NativeSelectOption,
} from "#/components/ui/native-select";
import type { Group } from "#/features/groups/members-panel";
import {
  useCachedQuery,
  useIsLive,
  useSessionQuery,
} from "#/features/offline/queries";
import { useIsMobile } from "#/hooks/use-mobile";
import { locale, m } from "#/i18n";
import { notifyError } from "#/lib/notify";

export type ExpenseOverview = FunctionReturnType<typeof api.expenses.overview>;
export type ExpenseEntry = ExpenseOverview["entries"][number];

const TWO_MEMBER_PRESETS: ReadonlyArray<[number, number]> = [
  [50, 50],
  [60, 40],
  [70, 30],
  [80, 20],
];

/** Single unique icon displayed for every expense across the app. */
export function ExpenseIconBadge({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground",
        className,
      )}
    >
      <Receipt className="size-5" />
    </span>
  );
}

function roundPct(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatPct(value: number): string {
  const rounded = roundPct(value);
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toLocaleString(locale, { maximumFractionDigits: 2 });
}

function parsePctInput(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return 0;
  if (!/^\d+(?:\.\d{0,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  return num;
}

function buildInitialPercentages(
  memberIds: ReadonlyArray<Id<"users">>,
  shares: ReadonlyArray<{ userId: Id<"users">; percentage: number }>,
): Record<string, string> {
  const byId = new Map(shares.map((s) => [s.userId, s.percentage]));
  const equal = equalPercentages(memberIds.length);
  const result: Record<string, string> = {};
  memberIds.forEach((id, i) => {
    const pct = byId.get(id) ?? equal[i];
    result[id] = formatPct(pct);
  });
  return result;
}

export function AddExpenseForm({
  group,
  editingExpense,
  autoFocus = false,
  onSaved,
}: {
  group: Group;
  editingExpense?: ExpenseEntry;
  autoFocus?: boolean;
  onSaved?: () => void;
}) {
  const me = useCachedQuery(api.users.me);
  const settings = useCachedQuery(api.expenses.settings, {
    groupId: group._id,
  });
  const addExpense = useMutation(api.expenses.add);
  const updateExpense = useMutation(api.expenses.update);
  const live = useIsLive();

  const labelId = useId();
  const amountId = useId();
  const paidById = useId();
  const labelRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  const orderedMembers = useMemo(() => {
    if (!settings) return group.members;
    const rank = new Map(
      settings.defaultShares.map((s, index) => [s.userId, index]),
    );
    return [...group.members].sort(
      (a, b) => (rank.get(a.userId) ?? 999) - (rank.get(b.userId) ?? 999),
    );
  }, [group.members, settings]);

  const memberIds = useMemo(
    () => orderedMembers.map((member) => member.userId),
    [orderedMembers],
  );

  const currency: CurrencyCode = settings?.currency ?? "EUR";
  const defaultStoreName = editingExpense
    ? null
    : (settings?.lastCheckedStoreName ?? null);

  const [label, setLabel] = useState(
    () => editingExpense?.label ?? defaultStoreName ?? "",
  );
  const [labelTouched, setLabelTouched] = useState(Boolean(editingExpense));
  const [amountText, setAmountText] = useState(() =>
    editingExpense
      ? formatEditableAmount(editingExpense.amountMinor, locale)
      : "",
  );
  const [paidBy, setPaidBy] = useState<Id<"users">>(
    () => editingExpense?.paidBy ?? me?._id ?? group.members[0]?.userId,
  );

  const [splitCustomized, setSplitCustomized] = useState(
    Boolean(editingExpense),
  );
  const [splitExpanded, setSplitExpanded] = useState(false);
  const [splitMode, setSplitMode] = useState<SplitMode>(
    () => editingExpense?.splitMode ?? settings?.splitMode ?? "equal",
  );
  const [includedIds, setIncludedIds] = useState<Set<Id<"users">>>(() => {
    if (editingExpense) {
      return new Set(
        editingExpense.splits
          .filter((s) => s.percentage > 0)
          .map((s) => s.userId),
      );
    }
    return new Set(memberIds);
  });
  const [pctInputs, setPctInputs] = useState<Record<string, string>>(() =>
    buildInitialPercentages(
      memberIds,
      editingExpense?.splits ?? settings?.defaultShares ?? [],
    ),
  );

  const [labelError, setLabelError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [splitError, setSplitError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Sync defaults once settings load (if the user has not edited yet).
  useEffect(() => {
    if (editingExpense || !settings) return;
    if (!labelTouched && !label && settings.lastCheckedStoreName) {
      setLabel(settings.lastCheckedStoreName);
    }
  }, [editingExpense, settings, labelTouched, label]);

  useEffect(() => {
    if (editingExpense || splitCustomized || !settings) return;
    setSplitMode(settings.splitMode);
    setIncludedIds(new Set(memberIds));
    setPctInputs(buildInitialPercentages(memberIds, settings.defaultShares));
  }, [editingExpense, splitCustomized, settings, memberIds]);

  useEffect(() => {
    if (!editingExpense && me?._id && !memberIds.includes(paidBy)) {
      setPaidBy(me._id);
    }
  }, [editingExpense, me?._id, memberIds, paidBy]);

  // Focus amount directly when label is already pre-filled from last checked store.
  useEffect(() => {
    if (!autoFocus) return;
    if (!editingExpense && defaultStoreName) {
      amountRef.current?.focus();
    } else {
      labelRef.current?.focus();
    }
  }, [autoFocus, editingExpense, defaultStoreName]);

  const trimmedQuery = label.trim();
  const suggestions = useSessionQuery(api.expenses.labelSuggestions, {
    groupId: group._id,
    query: labelTouched && trimmedQuery.length > 0 ? trimmedQuery : undefined,
    limit: 8,
  });
  const lastSuggestions = useRef<NonNullable<typeof suggestions>>([]);
  if (suggestions !== undefined) {
    lastSuggestions.current = suggestions;
  }
  const visibleSuggestions = suggestions ?? lastSuggestions.current;

  const parsedAmount = parseAmountToMinor(amountText);

  const currentPercentages = useMemo(() => {
    if (splitMode === "equal") {
      const active = memberIds.filter((id) => includedIds.has(id));
      const eq = equalPercentages(active.length);
      const map = new Map<Id<"users">, number>();
      active.forEach((id, i) => map.set(id, eq[i] ?? 0));
      return memberIds.map((userId) => ({
        userId,
        percentage: map.get(userId) ?? 0,
      }));
    }
    return memberIds.map((userId) => {
      const parsed = parsePctInput(pctInputs[userId] ?? "0");
      return { userId, percentage: parsed ?? 0 };
    });
  }, [splitMode, memberIds, includedIds, pctInputs]);

  const totalPctBasisPoints = useMemo(
    () =>
      currentPercentages.reduce(
        (sum, item) => sum + Math.round(item.percentage * 100),
        0,
      ),
    [currentPercentages],
  );
  const totalPctValid =
    splitMode === "equal"
      ? includedIds.size > 0
      : totalPctBasisPoints === 10_000;

  const previewAmounts = useMemo(() => {
    if (!parsedAmount || !totalPctValid) {
      return null;
    }
    const weights = currentPercentages.map((p) => p.percentage);
    if (weights.reduce((s, w) => s + w, 0) <= 0) {
      return null;
    }
    const parts = splitAmountMinor(parsedAmount, weights);
    return new Map(currentPercentages.map((p, i) => [p.userId, parts[i]]));
  }, [parsedAmount, totalPctValid, currentPercentages]);

  const splitSummaryText = useMemo(() => {
    if (splitMode === "equal" && includedIds.size === orderedMembers.length) {
      return m.expenses.equalPartsLabel;
    }
    return orderedMembers
      .map((member) => {
        const share = currentPercentages.find(
          (p) => p.userId === member.userId,
        );
        return `${member.name} ${formatPct(share?.percentage ?? 0)} %`;
      })
      .join(" · ");
  }, [splitMode, includedIds.size, orderedMembers, currentPercentages]);

  const handleToggleMember = (userId: Id<"users">, checked: boolean) => {
    setSplitCustomized(true);
    setIncludedIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(userId);
      } else {
        next.delete(userId);
      }
      if (next.size > 0) {
        setSplitError(null);
      }
      return next;
    });
  };

  const handlePercentageChange = (userId: Id<"users">, value: string) => {
    setSplitCustomized(true);
    setSplitError(null);
    setPctInputs((prev) => {
      const next = { ...prev, [userId]: value };
      // For two members, automatically keep the pair summing to 100%.
      if (memberIds.length === 2) {
        const parsed = parsePctInput(value);
        if (parsed !== null) {
          const otherId = memberIds.find((id) => id !== userId);
          if (otherId) {
            next[otherId] = formatPct(roundPct(100 - parsed));
          }
        }
      }
      return next;
    });
  };

  const applyTwoMemberPreset = (first: number, second: number) => {
    if (memberIds.length !== 2) return;
    setSplitCustomized(true);
    setSplitMode("percentage");
    setSplitError(null);
    setPctInputs({
      [memberIds[0]]: String(first),
      [memberIds[1]]: String(second),
    });
  };

  const resetToDefaultSplit = () => {
    setSplitCustomized(false);
    setSplitError(null);
    setSplitMode(settings?.splitMode ?? "equal");
    setIncludedIds(new Set(memberIds));
    setPctInputs(
      buildInitialPercentages(memberIds, settings?.defaultShares ?? []),
    );
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    const trimmedLabel = label.trim();
    if (!trimmedLabel) {
      setLabelError(m.expenses.labelRequired);
      labelRef.current?.focus();
      return;
    }

    const amountMinor = parseAmountToMinor(amountText);
    if (amountMinor === null) {
      setAmountError(m.expenses.amountInvalid);
      amountRef.current?.focus();
      return;
    }

    if (splitMode === "equal" && includedIds.size === 0) {
      setSplitExpanded(true);
      setSplitError(m.expenses.atLeastOneParticipant);
      return;
    }

    if (splitMode === "percentage" && totalPctBasisPoints !== 10_000) {
      setSplitExpanded(true);
      setSplitError(m.expenses.percentageSumError);
      return;
    }

    setPending(true);
    try {
      const splitsArg =
        splitMode === "equal"
          ? [...includedIds].map((userId) => ({ userId, percentage: 1 }))
          : currentPercentages;

      if (editingExpense) {
        await updateExpense({
          expenseId: editingExpense._id,
          label: trimmedLabel,
          amountMinor,
          paidBy,
          splitMode,
          splits: splitsArg,
        });
      } else {
        await addExpense({
          groupId: group._id,
          label: trimmedLabel,
          amountMinor,
          paidBy,
          ...(splitCustomized ? { splitMode, splits: splitsArg } : {}),
        });
      }
      onSaved?.();
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  };

  const normalizedLabel = normalizeItemName(label);
  const symbol = currencySymbol(currency, locale);

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="flex flex-col gap-4"
    >
      {/* Label + last checked store hint + common suggestions */}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor={labelId}>{m.expenses.labelField}</Label>
          {defaultStoreName &&
            normalizeItemName(defaultStoreName) === normalizedLabel && (
              <span className="text-xs text-muted-foreground">
                {m.expenses.lastStoreHint(defaultStoreName)}
              </span>
            )}
        </div>
        <Input
          ref={labelRef}
          id={labelId}
          value={label}
          onChange={(event) => {
            setLabel(event.target.value);
            setLabelTouched(true);
            if (event.target.value.trim()) {
              setLabelError(null);
            }
          }}
          placeholder={m.expenses.labelPlaceholder}
          maxLength={120}
          autoComplete="off"
          disabled={!live || pending}
          aria-invalid={labelError !== null || undefined}
          aria-describedby={labelError ? `${labelId}-error` : undefined}
          className="h-11"
        />
        {labelError && (
          <p id={`${labelId}-error`} className="text-xs text-destructive">
            {labelError}
          </p>
        )}

        {visibleSuggestions.length > 0 && (
          <div
            aria-label={m.expenses.suggestionsHeading}
            className="flex flex-wrap gap-1.5 pt-0.5"
          >
            {visibleSuggestions.map((suggestion) => {
              const selected =
                normalizeItemName(suggestion.label) === normalizedLabel;
              return (
                <button
                  key={suggestion.label}
                  type="button"
                  disabled={!live || pending}
                  aria-label={m.expenses.chooseSuggestion(suggestion.label)}
                  onClick={() => {
                    setLabel(suggestion.label);
                    setLabelTouched(true);
                    setLabelError(null);
                    amountRef.current?.focus();
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                    selected
                      ? "border-primary bg-secondary font-medium text-secondary-foreground"
                      : "border-border bg-card text-foreground hover:bg-accent",
                  )}
                >
                  {selected && (
                    <Check
                      aria-hidden="true"
                      className="size-3 shrink-0 text-primary"
                    />
                  )}
                  <span>{suggestion.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Amount & Payer */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

        <div className="space-y-1.5">
          <Label htmlFor={paidById}>{m.expenses.paidByField}</Label>
          <NativeSelect
            id={paidById}
            value={paidBy}
            onChange={(event) => setPaidBy(event.target.value as Id<"users">)}
            disabled={!live || pending}
            className="w-full [&_select]:h-11"
          >
            {orderedMembers.map((member) => (
              <NativeSelectOption key={member.userId} value={member.userId}>
                {member.name}
                {member.userId === me?._id ? ` ${m.groups.you}` : ""}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </div>

      {/* Split summary & optional customizer */}
      <div className="space-y-3 rounded-2xl border bg-muted/40 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold">
              {m.expenses.splitSectionTitle}
            </p>
            <p className="text-xs text-muted-foreground">
              {splitCustomized
                ? m.expenses.splitCustomSummary(splitSummaryText)
                : m.expenses.splitDefaultSummary(splitSummaryText)}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={splitExpanded}
            onClick={() => setSplitExpanded((open) => !open)}
          >
            <SlidersHorizontal aria-hidden="true" className="size-3.5" />
            {splitExpanded ? m.expenses.hideSplit : m.expenses.customizeSplit}
          </Button>
        </div>

        {!splitExpanded && previewAmounts && (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
            {orderedMembers.map((member) => {
              const part = previewAmounts.get(member.userId) ?? 0;
              return (
                <span key={member.userId}>
                  {member.name} : {formatMinorAmount(part, currency, locale)}
                </span>
              );
            })}
          </div>
        )}

        {splitExpanded && (
          <div className="space-y-3 border-t border-dashed pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="radiogroup"
                aria-label={m.expenses.splitSectionTitle}
                className="inline-flex rounded-lg bg-muted p-0.5"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={splitMode === "equal"}
                  onClick={() => {
                    setSplitCustomized(true);
                    setSplitMode("equal");
                    setSplitError(null);
                  }}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    splitMode === "equal"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {m.expenses.splitEqual}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={splitMode === "percentage"}
                  onClick={() => {
                    setSplitCustomized(true);
                    setSplitMode("percentage");
                    setSplitError(null);
                  }}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    splitMode === "percentage"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {m.expenses.splitCustom}
                </button>
              </div>
              {splitCustomized && !editingExpense && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetToDefaultSplit}
                >
                  <RotateCcw aria-hidden="true" className="size-3.5" />
                  {m.expenses.resetSplit}
                </Button>
              )}
            </div>

            {splitMode === "equal" ? (
              <ul className="space-y-2">
                {orderedMembers.map((member) => {
                  const checked = includedIds.has(member.userId);
                  const part = previewAmounts?.get(member.userId);
                  return (
                    <li
                      key={member.userId}
                      className="flex items-center justify-between gap-2"
                    >
                      <label className="flex min-w-0 cursor-pointer items-center gap-2.5">
                        <Checkbox
                          checked={checked}
                          aria-label={m.expenses.includeMember(member.name)}
                          onCheckedChange={(value) =>
                            handleToggleMember(member.userId, value === true)
                          }
                        />
                        <span className="truncate text-sm font-medium">
                          {member.name}
                        </span>
                      </label>
                      {part !== undefined && (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatMinorAmount(part, currency, locale)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="space-y-3">
                {memberIds.length === 2 && (
                  <div className="flex flex-wrap gap-1.5">
                    {TWO_MEMBER_PRESETS.map(([first, second]) => (
                      <Button
                        key={`${first}-${second}`}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => applyTwoMemberPreset(first, second)}
                      >
                        {first}/{second}
                      </Button>
                    ))}
                  </div>
                )}

                <ul className="space-y-2">
                  {orderedMembers.map((member) => {
                    const part = previewAmounts?.get(member.userId);
                    return (
                      <li
                        key={member.userId}
                        className="flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {member.name}
                          </span>
                          {part !== undefined && (
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {formatMinorAmount(part, currency, locale)}
                            </span>
                          )}
                        </div>
                        <div className="relative w-24 shrink-0">
                          <Input
                            type="text"
                            inputMode="decimal"
                            aria-label={m.expenses.percentageFor(member.name)}
                            value={pctInputs[member.userId] ?? "0"}
                            onChange={(event) =>
                              handlePercentageChange(
                                member.userId,
                                event.target.value,
                              )
                            }
                            disabled={!live || pending}
                            className="h-9 pr-7 text-right tabular-nums"
                          />
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground"
                          >
                            %
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <p
                  className={cn(
                    "text-right text-xs font-medium tabular-nums",
                    totalPctBasisPoints === 10_000
                      ? "text-muted-foreground"
                      : "text-destructive",
                  )}
                >
                  {m.expenses.totalPercentage(
                    formatPct(totalPctBasisPoints / 100),
                  )}
                </p>
              </div>
            )}

            {splitError && (
              <p className="text-xs text-destructive">{splitError}</p>
            )}
          </div>
        )}
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={!live || pending}
        className="w-full"
      >
        {editingExpense ? (
          <>
            <Pencil aria-hidden="true" />
            {m.expenses.saveExpense}
          </>
        ) : (
          <>
            <Plus aria-hidden="true" />
            {m.expenses.addButton}
          </>
        )}
      </Button>
    </form>
  );
}

/**
 * Responsive Drawer (phone) / Dialog (desktop) hosting `AddExpenseForm` for
 * adding or editing an expense.
 */
export function ExpenseFormModal({
  group,
  editingExpense,
  open,
  onOpenChange,
}: {
  group: Group;
  editingExpense?: ExpenseEntry;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const isPhone = useIsMobile();
  const title = editingExpense ? m.expenses.editTitle : m.expenses.addTitle;

  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
        <DrawerContent className="max-h-[90svh] pb-[env(safe-area-inset-bottom)]">
          <DrawerHeader className="flex-row items-center justify-between gap-3 pb-2 text-left!">
            <DrawerTitle className="lettering text-2xl">{title}</DrawerTitle>
            <DrawerClose render={<Button variant="ghost" size="sm" />}>
              {m.common.cancel}
            </DrawerClose>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pt-2 pb-6">
            {open && (
              <AddExpenseForm
                group={group}
                editingExpense={editingExpense}
                autoFocus
                onSaved={() => onOpenChange(false)}
              />
            )}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="lettering text-2xl">{title}</DialogTitle>
        </DialogHeader>
        {open && (
          <AddExpenseForm
            group={group}
            editingExpense={editingExpense}
            autoFocus
            onSaved={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
