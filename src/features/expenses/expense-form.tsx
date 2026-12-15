import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Equal, Pencil, Plus, Receipt, RotateCcw, X } from "lucide-react";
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
import type { CurrencyCode } from "#convex/lib/expenseMath";
import { normalizeItemName } from "#convex/lib/itemText";
import { resolveExpenseEmoji } from "#convex/lib/placeEmoji";
import { PersonAvatar } from "#/components/app/person-avatar";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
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
import { EmojiGlyph, EmojiPicker } from "#/features/items/emoji-picker";
import {
  useCachedQuery,
  useIsLive,
  useSessionQuery,
} from "#/features/offline/queries";
import { useIsMobile } from "#/hooks/use-mobile";
import { locale, m } from "#/i18n";
import { notifyError } from "#/lib/notify";
import { colorOfMember } from "#/lib/member-colors";
import {
  MIN_EXPENSE_DATE,
  resolvePaidAt,
  toDateInputValue,
} from "./expense-date";
import { SplitBar } from "./expense-modals";
import {
  resolveLastCheckedStoreName,
  setLastCheckedStore,
} from "./last-checked-store";
import {
  amountsToPercentages,
  editSplitAmount,
  editSplitPercentage,
  formatPct as formatPctLocale,
  parsePctInput,
  parseSplitAmountMinor,
  percentagesToAmountInputs,
  resolvePercentagesForUnitSwitch,
  setEqualSplit,
  syncAmountsToTotal,
  toggleAmountMember,
  toggleSplitMember,
} from "./split-editor-math";
import type { SplitEditorState, SplitUnit } from "./split-editor-math";

export type ExpenseOverview = FunctionReturnType<typeof api.expenses.overview>;
export type ExpenseEntry = FunctionReturnType<
  typeof api.expenses.list
>["page"][number];

const TWO_MEMBER_PRESETS: ReadonlyArray<[number, number]> = [
  [50, 50],
  [60, 40],
  [70, 30],
  [80, 20],
];

/** The round badge of an expense: its emoji, or a receipt when it has none. */
export function ExpenseIconBadge({
  emoji,
  className,
}: {
  emoji?: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground",
        className,
      )}
    >
      {emoji ? (
        <EmojiGlyph emoji={emoji} className="text-xl" />
      ) : (
        <Receipt className="size-5" />
      )}
    </span>
  );
}

function formatPct(value: number): string {
  return formatPctLocale(value, locale);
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

function buildInitialSplitState(
  memberIds: ReadonlyArray<Id<"users">>,
  shares: ReadonlyArray<{ userId: Id<"users">; percentage: number }>,
  unit: SplitUnit,
  totalMinor: number | null,
  savedAmounts?: ReadonlyArray<{ userId: Id<"users">; amountMinor: number }>,
): SplitEditorState {
  if (unit === "amount" && savedAmounts && savedAmounts.length > 0) {
    const byId = new Map(savedAmounts.map((s) => [s.userId, s.amountMinor]));
    const includedIds = new Set<string>(
      memberIds.filter((id) => (byId.get(id) ?? 0) > 0),
    );
    if (includedIds.size === 0) {
      for (const id of memberIds) {
        includedIds.add(id);
      }
    }
    const pctInputs: Record<string, string> = {};
    for (const id of memberIds) {
      pctInputs[id] = formatEditableAmount(byId.get(id) ?? 0, locale);
    }
    return {
      includedIds,
      manualIds: new Set(),
      pctInputs,
    };
  }

  const rawPctInputs = buildInitialPercentages(memberIds, shares);
  const includedIds = new Set<string>(
    shares.length > 0
      ? memberIds.filter(
          (id) => (parsePctInput(rawPctInputs[id] ?? "0") ?? 0) > 0,
        )
      : memberIds,
  );
  if (includedIds.size === 0) {
    for (const id of memberIds) {
      includedIds.add(id);
    }
  }
  const percentages = memberIds.map((userId) => ({
    userId,
    percentage: includedIds.has(userId)
      ? (parsePctInput(rawPctInputs[userId] ?? "0") ?? 0)
      : 0,
  }));

  const pctInputs =
    unit === "amount"
      ? percentagesToAmountInputs(
          memberIds,
          includedIds,
          percentages,
          totalMinor,
          locale,
        )
      : rawPctInputs;

  return {
    includedIds,
    manualIds: new Set(),
    pctInputs,
  };
}

export function AddExpenseForm({
  group,
  editingExpense,
  autoFocus = false,
  formId,
  hideSubmitButton = false,
  onPendingChange,
  onSaved,
}: {
  group: Group;
  editingExpense?: ExpenseEntry;
  autoFocus?: boolean;
  formId?: string;
  hideSubmitButton?: boolean;
  onPendingChange?: (pending: boolean) => void;
  onSaved?: () => void;
}) {
  const me = useCachedQuery(api.users.me);
  const settings = useCachedQuery(api.expenses.settings, {
    groupId: group._id,
  });
  const stores = useCachedQuery(api.stores.list, { groupId: group._id });
  const addExpense = useMutation(api.expenses.add);
  const updateExpense = useMutation(api.expenses.update);
  const live = useIsLive();

  const labelId = useId();
  const amountId = useId();
  const paidById = useId();
  const paidByLabelId = useId();
  const dateId = useId();
  const splitErrorId = useId();
  const labelRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const splitInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const splitCheckboxRefs = useRef<Record<string, HTMLElement | null>>({});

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
  const [defaultStoreName] = useState<string | null>(() =>
    editingExpense ? null : resolveLastCheckedStoreName(group._id, stores),
  );

  const [label, setLabel] = useState(
    () => editingExpense?.label ?? defaultStoreName ?? "",
  );
  // Until the member picks one, the emoji follows the label: the one of the
  // store of that name, or the one the label suggests.
  const [chosenEmoji, setChosenEmoji] = useState<string | null>(() =>
    editingExpense?.emoji &&
    editingExpense.emoji !==
      resolveExpenseEmoji(editingExpense.label, stores ?? [])
      ? editingExpense.emoji
      : null,
  );
  const emoji = chosenEmoji ?? resolveExpenseEmoji(label, stores ?? []);
  const [labelTouched, setLabelTouched] = useState(Boolean(editingExpense));
  const [chipSelected, setChipSelected] = useState(
    () => !editingExpense && Boolean(defaultStoreName),
  );
  const [amountText, setAmountText] = useState(() =>
    editingExpense
      ? formatEditableAmount(editingExpense.amountMinor, locale)
      : "",
  );
  const [paidBy, setPaidBy] = useState<Id<"users">>(
    () => editingExpense?.paidBy ?? me?._id ?? group.members[0]?.userId,
  );

  const [dateText, setDateText] = useState(() =>
    toDateInputValue(editingExpense?.paidAt ?? Date.now()),
  );

  const [splitUnit, setSplitUnit] = useState<SplitUnit>(() =>
    editingExpense?.splitMode === "amount" ? "amount" : "percentage",
  );
  const [splitCustomized, setSplitCustomized] = useState(
    Boolean(editingExpense),
  );
  const [preservedPercentages, setPreservedPercentages] = useState<
    Array<{ userId: Id<"users">; percentage: number }>
  >(() =>
    editingExpense?.splitMode === "amount"
      ? editingExpense.splits.map((s) => ({
          userId: s.userId,
          percentage: s.percentage,
        }))
      : [],
  );
  const [amountManuallyEdited, setAmountManuallyEdited] = useState(false);
  const [preserveExactInitialAmounts, setPreserveExactInitialAmounts] =
    useState(() => editingExpense?.splitMode === "amount");
  const [splitState, setSplitState] = useState<SplitEditorState>(() =>
    buildInitialSplitState(
      memberIds,
      editingExpense?.splits ?? settings?.defaultShares ?? [],
      editingExpense?.splitMode === "amount" ? "amount" : "percentage",
      editingExpense?.amountMinor ?? null,
      editingExpense?.splitMode === "amount"
        ? editingExpense.splits
        : undefined,
    ),
  );
  const { includedIds, manualIds, pctInputs } = splitState;

  const [labelError, setLabelError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [splitError, setSplitError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    onPendingChange?.(pending);
  }, [pending, onPendingChange]);

  const parsedAmount = parseAmountToMinor(amountText);

  useEffect(() => {
    if (editingExpense || splitCustomized || !settings) return;
    setSplitState(
      buildInitialSplitState(
        memberIds,
        settings.defaultShares,
        splitUnit,
        parsedAmount,
      ),
    );
  }, [
    editingExpense,
    splitCustomized,
    settings,
    memberIds,
    splitUnit,
    parsedAmount,
  ]);

  useEffect(() => {
    if (splitUnit !== "amount" || preserveExactInitialAmounts) return;
    setSplitState((prev) =>
      syncAmountsToTotal(
        prev,
        memberIds,
        parsedAmount,
        locale,
        preservedPercentages,
        !amountManuallyEdited,
      ),
    );
  }, [
    splitUnit,
    preserveExactInitialAmounts,
    parsedAmount,
    memberIds,
    preservedPercentages,
    amountManuallyEdited,
  ]);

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
  const isFilteringSuggestions =
    labelTouched && !chipSelected && trimmedQuery.length > 0;
  const suggestions = useSessionQuery(api.expenses.labelSuggestions, {
    groupId: group._id,
    query: isFilteringSuggestions ? trimmedQuery : undefined,
    limit: 8,
  });
  const lastSuggestions = useRef<NonNullable<typeof suggestions>>([]);
  if (suggestions !== undefined) {
    lastSuggestions.current = suggestions;
  }
  const rawSuggestions = suggestions ?? lastSuggestions.current;
  const visibleSuggestions = useMemo(() => {
    if (!defaultStoreName || isFilteringSuggestions) {
      return rawSuggestions;
    }
    const targetKey = normalizeItemName(defaultStoreName);
    const existing = rawSuggestions.find(
      (item) => normalizeItemName(item.label) === targetKey,
    );
    const rest = rawSuggestions.filter(
      (item) => normalizeItemName(item.label) !== targetKey,
    );
    return [
      existing ?? {
        label: defaultStoreName,
        emoji: resolveExpenseEmoji(defaultStoreName, stores ?? []),
        reason: "store" as const,
      },
      ...rest,
    ];
  }, [defaultStoreName, isFilteringSuggestions, rawSuggestions, stores]);

  const currentPercentages = useMemo(() => {
    if (splitUnit === "amount") {
      const fromAmounts = amountsToPercentages(
        memberIds,
        includedIds,
        pctInputs,
      );
      return resolvePercentagesForUnitSwitch(
        memberIds,
        includedIds,
        fromAmounts,
        preservedPercentages,
      ).map((p) => ({
        userId: p.userId as Id<"users">,
        percentage: p.percentage,
      }));
    }
    return memberIds.map((userId) => {
      if (!includedIds.has(userId)) {
        return { userId, percentage: 0 };
      }
      const parsed = parsePctInput(pctInputs[userId] ?? "0");
      return { userId, percentage: parsed ?? 0 };
    });
  }, [splitUnit, memberIds, includedIds, pctInputs, preservedPercentages]);

  const totalAmountSplitMinor = useMemo(
    () =>
      memberIds.reduce(
        (sum, id) =>
          includedIds.has(id)
            ? sum + (parseSplitAmountMinor(pctInputs[id] ?? "0") ?? 0)
            : sum,
        0,
      ),
    [memberIds, includedIds, pctInputs],
  );

  const isEqualAcrossIncluded = useMemo(() => {
    const active = memberIds.filter((id) => includedIds.has(id));
    if (active.length === 0) return false;
    if (splitUnit === "amount" && parsedAmount !== null) {
      const expectedMinor = splitAmountMinor(
        parsedAmount,
        Array<number>(active.length).fill(1),
      );
      return active.every(
        (id, i) =>
          (parseSplitAmountMinor(pctInputs[id] ?? "0") ?? 0) ===
          expectedMinor[i],
      );
    }
    const expected = equalPercentages(active.length);
    const expectedById = new Map<string, number>();
    active.forEach((id, i) => expectedById.set(id, expected[i] ?? 0));
    return currentPercentages.every(
      (item) =>
        Math.round(item.percentage * 100) ===
        Math.round((expectedById.get(item.userId) ?? 0) * 100),
    );
  }, [
    memberIds,
    includedIds,
    splitUnit,
    parsedAmount,
    pctInputs,
    currentPercentages,
  ]);

  const totalPctBasisPoints = useMemo(
    () =>
      currentPercentages.reduce(
        (sum, item) => sum + Math.round(item.percentage * 100),
        0,
      ),
    [currentPercentages],
  );
  const splitValuesValid =
    includedIds.size > 0 &&
    (splitUnit === "amount"
      ? parsedAmount !== null && totalAmountSplitMinor === parsedAmount
      : totalPctBasisPoints === 10_000);

  const previewAmounts = useMemo(() => {
    if (!parsedAmount || !splitValuesValid) {
      return null;
    }
    if (splitUnit === "amount") {
      return new Map(
        memberIds.map((userId) => [
          userId,
          includedIds.has(userId)
            ? (parseSplitAmountMinor(pctInputs[userId] ?? "0") ?? 0)
            : 0,
        ]),
      );
    }
    const weights = currentPercentages.map((p) => p.percentage);
    if (weights.reduce((s, w) => s + w, 0) <= 0) {
      return null;
    }
    const parts = splitAmountMinor(parsedAmount, weights);
    return new Map(currentPercentages.map((p, i) => [p.userId, parts[i]]));
  }, [
    parsedAmount,
    splitValuesValid,
    splitUnit,
    memberIds,
    includedIds,
    pctInputs,
    currentPercentages,
  ]);

  const splitSummaryText = useMemo(() => {
    if (isEqualAcrossIncluded && includedIds.size === orderedMembers.length) {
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
  }, [
    isEqualAcrossIncluded,
    includedIds.size,
    orderedMembers,
    currentPercentages,
  ]);

  const handleUnitChange = (nextUnit: SplitUnit) => {
    if (nextUnit === splitUnit) return;
    setSplitError(null);
    setPreserveExactInitialAmounts(false);
    const pctMap = currentPercentages;
    if (nextUnit === "amount") {
      setPreservedPercentages(pctMap);
    }
    setAmountManuallyEdited(false);
    const nextInputs =
      nextUnit === "amount"
        ? percentagesToAmountInputs(
            memberIds,
            includedIds,
            pctMap,
            parsedAmount,
            locale,
          )
        : Object.fromEntries(
            pctMap.map((p) => [p.userId, formatPct(p.percentage)]),
          );
    setSplitUnit(nextUnit);
    setSplitState({
      includedIds: new Set(includedIds),
      manualIds: new Set(manualIds),
      pctInputs: nextInputs,
    });
  };

  const handleToggleMember = (userId: Id<"users">, checked: boolean) => {
    setSplitCustomized(true);
    setPreserveExactInitialAmounts(false);
    if (splitUnit === "amount" && parsedAmount && parsedAmount > 0) {
      setPreservedPercentages([]);
      setAmountManuallyEdited(false);
    }
    setSplitState((prev) => {
      const next =
        splitUnit === "amount"
          ? toggleAmountMember(
              prev,
              memberIds,
              userId,
              checked,
              parsedAmount,
              locale,
            )
          : toggleSplitMember(prev, memberIds, userId, checked, locale);
      if (next.includedIds.size > 0) {
        setSplitError(null);
      }
      return next;
    });
  };

  const handleSplitValueChange = (userId: Id<"users">, value: string) => {
    setSplitCustomized(true);
    setSplitError(null);
    setPreserveExactInitialAmounts(false);
    if (splitUnit === "amount") {
      setAmountManuallyEdited(true);
    }
    setSplitState((prev) => {
      if (splitUnit === "amount") {
        return editSplitAmount(
          prev,
          memberIds,
          userId,
          value,
          parsedAmount,
          locale,
        );
      }
      return editSplitPercentage(prev, memberIds, userId, value, locale);
    });
  };

  const applyEqualSplit = () => {
    setSplitCustomized(true);
    setSplitError(null);
    setPreserveExactInitialAmounts(false);
    setPreservedPercentages([]);
    setAmountManuallyEdited(false);
    setSplitState((prev) =>
      setEqualSplit(
        memberIds,
        prev.includedIds,
        locale,
        splitUnit,
        parsedAmount,
      ),
    );
  };

  const applyTwoMemberPreset = (first: number, second: number) => {
    if (memberIds.length !== 2) return;
    setSplitCustomized(true);
    setSplitError(null);
    setPreserveExactInitialAmounts(false);
    const presetPercentages = [
      { userId: memberIds[0], percentage: first },
      { userId: memberIds[1], percentage: second },
    ];
    setPreservedPercentages(presetPercentages);
    setAmountManuallyEdited(false);
    const allIncluded = new Set<string>(memberIds);
    const nextInputs =
      splitUnit === "amount"
        ? percentagesToAmountInputs(
            memberIds,
            allIncluded,
            presetPercentages,
            parsedAmount,
            locale,
          )
        : {
            [memberIds[0]]: String(first),
            [memberIds[1]]: String(second),
          };
    setSplitState({
      includedIds: allIncluded,
      manualIds: new Set(),
      pctInputs: nextInputs,
    });
  };

  const resetToDefaultSplit = () => {
    setSplitCustomized(false);
    setSplitError(null);
    setPreserveExactInitialAmounts(false);
    setPreservedPercentages(settings?.defaultShares ?? []);
    setAmountManuallyEdited(false);
    setSplitState(
      buildInitialSplitState(
        memberIds,
        settings?.defaultShares ?? [],
        splitUnit,
        parsedAmount,
      ),
    );
  };

  const focusInvalidSplitInput = () => {
    const targetId =
      memberIds.find((id) => includedIds.has(id) && manualIds.has(id)) ??
      memberIds.find((id) => includedIds.has(id));
    const input = targetId ? splitInputRefs.current[targetId] : null;
    if (input) {
      input.scrollIntoView({ block: "center", behavior: "smooth" });
      input.focus();
    }
  };

  const focusFirstSplitCheckbox = () => {
    const firstId = memberIds[0];
    const checkbox = firstId ? splitCheckboxRefs.current[firstId] : null;
    if (checkbox) {
      checkbox.scrollIntoView({ block: "center", behavior: "smooth" });
      checkbox.focus();
    }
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

    const paidAt = resolvePaidAt(dateText, Date.now(), editingExpense?.paidAt);
    if (paidAt === null) {
      setDateError(m.expenses.dateInvalid);
      dateRef.current?.focus();
      return;
    }

    if (includedIds.size === 0) {
      setSplitError(m.expenses.atLeastOneParticipant);
      focusFirstSplitCheckbox();
      return;
    }

    if (splitUnit === "amount" && totalAmountSplitMinor !== amountMinor) {
      setSplitError(m.expenses.amountSumError);
      focusInvalidSplitInput();
      return;
    }

    if (splitUnit === "percentage" && totalPctBasisPoints !== 10_000) {
      setSplitError(m.expenses.percentageSumError);
      focusInvalidSplitInput();
      return;
    }

    setPending(true);
    try {
      const isAmountMode =
        splitUnit === "amount" &&
        !(manualIds.size === 0 && isEqualAcrossIncluded);
      const resolvedSplitMode = isAmountMode
        ? ("amount" as const)
        : isEqualAcrossIncluded
          ? ("equal" as const)
          : ("percentage" as const);
      const splitPayload =
        resolvedSplitMode === "amount"
          ? {
              splitMode: "amount" as const,
              splitAmounts: memberIds.map((userId) => ({
                userId,
                amountMinor: includedIds.has(userId)
                  ? (parseSplitAmountMinor(pctInputs[userId] ?? "0") ?? 0)
                  : 0,
              })),
            }
          : {
              splitMode: resolvedSplitMode,
              splits:
                resolvedSplitMode === "equal"
                  ? memberIds
                      .filter((userId) => includedIds.has(userId))
                      .map((userId) => ({ userId, percentage: 1 }))
                  : currentPercentages,
            };

      if (editingExpense) {
        await updateExpense({
          expenseId: editingExpense._id,
          label: trimmedLabel,
          emoji: chosenEmoji ?? undefined,
          amountMinor,
          paidBy,
          paidAt,
          ...splitPayload,
        });
      } else {
        await addExpense({
          groupId: group._id,
          label: trimmedLabel,
          emoji: chosenEmoji ?? undefined,
          amountMinor,
          paidBy,
          paidAt,
          ...(splitCustomized ? splitPayload : {}),
        });
        setLastCheckedStore(group._id, null);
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
      id={formId}
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="flex min-w-0 flex-col gap-4"
    >
      {/* Label + last checked store hint + common suggestions */}
      <div className="min-w-0 space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor={labelId}>{m.expenses.labelField}</Label>
          {defaultStoreName &&
            normalizeItemName(defaultStoreName) === normalizedLabel && (
              <span className="text-xs text-muted-foreground">
                {m.expenses.lastStoreHint(defaultStoreName)}
              </span>
            )}
        </div>
        <div className="flex gap-2">
          <EmojiPicker
            kind="expense"
            itemText={label.trim() || m.expenses.labelField}
            triggerLabel={m.expenses.emojiLabel(emoji)}
            emoji={emoji}
            disabled={!live || pending}
            triggerClassName="size-11 border bg-card"
            allowSameEmoji
            onSelect={setChosenEmoji}
          />
          <div className="relative min-w-0 flex-1">
            <Input
              ref={labelRef}
              id={labelId}
              value={label}
              onChange={(event) => {
                setLabel(event.target.value);
                setLabelTouched(true);
                setChipSelected(false);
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
              className="h-11 pr-10"
            />
            {label.length > 0 && (
              <button
                type="button"
                disabled={!live || pending}
                aria-label={m.expenses.clearLabel}
                onClick={() => {
                  setLabel("");
                  setChosenEmoji(null);
                  setLabelTouched(false);
                  setChipSelected(false);
                  setLabelError(null);
                  labelRef.current?.focus();
                }}
                className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            )}
          </div>
        </div>
        {labelError && (
          <p id={`${labelId}-error`} className="text-xs text-destructive">
            {labelError}
          </p>
        )}

        <div
          aria-label={m.expenses.suggestionsHeading}
          className="flex min-h-12 flex-nowrap items-center gap-2 overflow-x-auto py-1 touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {visibleSuggestions.map((suggestion) => {
            const selected =
              normalizeItemName(suggestion.label) === normalizedLabel;
            return (
              <button
                key={suggestion.label}
                type="button"
                disabled={!live || pending}
                aria-pressed={selected}
                aria-label={
                  selected
                    ? m.expenses.unselectSuggestion(suggestion.label)
                    : m.expenses.chooseSuggestion(suggestion.label)
                }
                onClick={() => {
                  setChosenEmoji(null);
                  if (selected) {
                    setLabel("");
                    setLabelTouched(false);
                    setChipSelected(false);
                    setLabelError(null);
                    labelRef.current?.focus();
                    return;
                  }
                  setLabel(suggestion.label);
                  setLabelTouched(true);
                  setChipSelected(true);
                  setLabelError(null);
                  amountRef.current?.focus();
                }}
                className={cn(
                  "inline-flex min-h-10 shrink-0 items-center rounded-full border px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                  selected
                    ? "border-primary bg-primary font-semibold text-primary-foreground shadow-xs hover:bg-primary/90"
                    : "border-border bg-card text-foreground hover:bg-accent",
                )}
              >
                <EmojiGlyph
                  emoji={suggestion.emoji}
                  className="mr-1.5 text-base"
                />
                <span>{suggestion.label}</span>
              </button>
            );
          })}
        </div>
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
                const nextMinor = parseAmountToMinor(event.target.value);
                if (nextMinor !== null) {
                  setAmountError(null);
                }
                if (
                  preserveExactInitialAmounts &&
                  nextMinor !== editingExpense?.amountMinor
                ) {
                  setPreserveExactInitialAmounts(false);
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
          <Label id={paidByLabelId} htmlFor={paidById}>
            {m.expenses.paidByField}
          </Label>
          {(() => {
            const payerIndex = orderedMembers.findIndex(
              (member) => member.userId === paidBy,
            );
            const selectedPayer =
              payerIndex >= 0
                ? orderedMembers[payerIndex]
                : orderedMembers.at(0);
            return (
              <Select
                value={paidBy}
                onValueChange={(value) => {
                  if (value) setPaidBy(value);
                }}
                disabled={!live || pending}
              >
                <SelectTrigger
                  id={paidById}
                  aria-labelledby={paidByLabelId}
                  className="h-11! w-full rounded-xl px-3"
                >
                  <SelectValue>
                    {() =>
                      selectedPayer ? (
                        <span className="flex min-w-0 items-center gap-2.5">
                          <PersonAvatar
                            name={selectedPayer.name}
                            image={selectedPayer.image}
                            color={selectedPayer.color}
                            className="size-6 text-[0.65rem]"
                          />
                          <span className="truncate font-medium">
                            {selectedPayer.name}
                            {selectedPayer.userId === me?._id
                              ? ` ${m.groups.you}`
                              : ""}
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
                  {orderedMembers.map((member) => (
                    <SelectItem
                      key={member.userId}
                      value={member.userId}
                      className="min-h-11 rounded-lg px-2.5 py-2"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <PersonAvatar
                          name={member.name}
                          image={member.image}
                          color={member.color}
                          className="size-6 text-[0.65rem]"
                        />
                        <span className="truncate">
                          {member.name}
                          {member.userId === me?._id ? ` ${m.groups.you}` : ""}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            );
          })()}
        </div>
      </div>

      {/* Date: today by default, never in the future */}
      <div className="space-y-1.5">
        <Label htmlFor={dateId}>{m.expenses.dateField}</Label>
        <Input
          ref={dateRef}
          id={dateId}
          type="date"
          value={dateText}
          min={MIN_EXPENSE_DATE}
          max={toDateInputValue(Date.now())}
          onChange={(event) => {
            setDateText(event.target.value);
            setDateError(null);
          }}
          disabled={!live || pending}
          aria-invalid={dateError !== null || undefined}
          aria-describedby={dateError ? `${dateId}-error` : undefined}
          className="h-11 tabular-nums"
        />
        {dateError && (
          <p id={`${dateId}-error`} className="text-xs text-destructive">
            {dateError}
          </p>
        )}
      </div>

      {/* Always-editable split section with live proportional bar */}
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

        <SplitBar
          rows={currentPercentages.map((row) => ({
            ...row,
            color: colorOfMember(group.members, row.userId),
          }))}
        />

        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!live || pending}
              onClick={applyEqualSplit}
            >
              <Equal aria-hidden="true" className="size-3.5" />
              {m.expenses.splitEqual}
            </Button>
            {memberIds.length === 2 &&
              TWO_MEMBER_PRESETS.map(([first, second]) => (
                <Button
                  key={`${first}-${second}`}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!live || pending}
                  onClick={() => applyTwoMemberPreset(first, second)}
                >
                  {first}/{second}
                </Button>
              ))}
          </div>

          <div
            role="radiogroup"
            aria-label={m.expenses.splitUnitLabel}
            className="inline-flex rounded-xl border border-border bg-muted/60 p-1"
          >
            {(
              [
                ["percentage", m.expenses.splitUnitPercent],
                ["amount", symbol],
              ] as const
            ).map(([unit, unitLabel]) => (
              <button
                key={unit}
                type="button"
                role="radio"
                aria-checked={splitUnit === unit}
                disabled={!live || pending}
                onClick={() => handleUnitChange(unit)}
                className={cn(
                  "min-h-9 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  splitUnit === unit
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "text-foreground/80 hover:text-foreground",
                )}
              >
                {unitLabel}
              </button>
            ))}
          </div>
        </div>

        <ul className="divide-y divide-dashed rounded-2xl border bg-card">
          {orderedMembers.map((member) => {
            const checked = includedIds.has(member.userId);
            const isManual = checked && manualIds.has(member.userId);
            const part = previewAmounts?.get(member.userId);
            const pct =
              currentPercentages.find((p) => p.userId === member.userId)
                ?.percentage ?? 0;
            const inputAriaLabel =
              splitUnit === "amount"
                ? m.expenses.amountFor(member.name)
                : m.expenses.percentageFor(member.name);
            const inputSuffix = splitUnit === "amount" ? symbol : "%";
            return (
              <li
                key={member.userId}
                className={cn(
                  "flex items-center justify-between gap-3 px-3 py-2.5 transition-opacity",
                  !checked && "opacity-60",
                )}
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                  <Checkbox
                    ref={(el) => {
                      splitCheckboxRefs.current[member.userId] = el;
                    }}
                    checked={checked}
                    disabled={!live || pending}
                    aria-label={m.expenses.includeMember(member.name)}
                    onCheckedChange={(value) =>
                      handleToggleMember(member.userId, value === true)
                    }
                  />
                  <PersonAvatar
                    name={member.name}
                    image={member.image}
                    color={member.color}
                    className="size-7 text-[0.7rem]"
                    fallbackClassName={
                      checked ? undefined : "bg-muted text-muted-foreground"
                    }
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {member.name}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-1.5 text-xs tabular-nums">
                      {splitUnit !== "percentage" && (
                        <span className="text-muted-foreground">
                          {formatPct(pct)} %
                        </span>
                      )}
                      {splitUnit !== "amount" && part !== undefined && (
                        <span className="text-sm font-semibold text-primary">
                          {formatMinorAmount(part, currency, locale)}
                        </span>
                      )}
                    </span>
                  </span>
                </label>
                <div className="relative w-24 shrink-0">
                  <Input
                    ref={(el) => {
                      splitInputRefs.current[member.userId] = el;
                    }}
                    type="text"
                    inputMode="decimal"
                    aria-label={inputAriaLabel}
                    aria-invalid={
                      splitError !== null && checked ? true : undefined
                    }
                    aria-describedby={splitError ? splitErrorId : undefined}
                    data-split-source={isManual ? "manual" : "auto"}
                    value={pctInputs[member.userId] ?? "0"}
                    onFocus={(event) => {
                      const input = event.currentTarget;
                      input.select();
                      requestAnimationFrame(() => {
                        if (document.activeElement === input) {
                          input.select();
                        }
                      });
                    }}
                    onChange={(event) =>
                      handleSplitValueChange(member.userId, event.target.value)
                    }
                    disabled={!live || pending || !checked}
                    className={cn(
                      "h-9 text-right tabular-nums",
                      inputSuffix ? "pr-7" : "pr-3",
                      checked &&
                        (isManual
                          ? "border-primary bg-background font-semibold text-foreground"
                          : "border-dashed bg-muted/40 text-muted-foreground"),
                    )}
                  />
                  {inputSuffix && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground"
                    >
                      {inputSuffix}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-4 rounded border border-dashed border-input bg-muted/40"
              />
              {m.expenses.autoCalculatedHint}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-4 rounded border border-primary bg-background"
              />
              {m.expenses.manualEditedHint}
            </span>
          </div>
          <p
            className={cn(
              "text-right text-xs font-medium tabular-nums",
              splitValuesValid ? "text-muted-foreground" : "text-destructive",
            )}
          >
            {splitUnit === "amount"
              ? m.expenses.totalAmountSplit(
                  formatMinorAmount(totalAmountSplitMinor, currency, locale),
                  formatMinorAmount(parsedAmount ?? 0, currency, locale),
                )
              : m.expenses.totalPercentage(
                  formatPct(totalPctBasisPoints / 100),
                )}
          </p>
        </div>

        {splitError && (
          <p id={splitErrorId} className="text-xs text-destructive">
            {splitError}
          </p>
        )}
      </div>

      {!hideSubmitButton && (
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
      )}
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
  const live = useIsLive();
  const formId = useId();
  const [pending, setPending] = useState(false);
  const [sessionKey, setSessionKey] = useState(0);
  const wasOpenRef = useRef(false);
  const lastEditingRef = useRef<ExpenseEntry | undefined>(undefined);

  if (open && !wasOpenRef.current) {
    wasOpenRef.current = true;
    lastEditingRef.current = editingExpense;
    setSessionKey((k) => k + 1);
  } else if (!open && wasOpenRef.current) {
    wasOpenRef.current = false;
  }
  if (open) {
    lastEditingRef.current = editingExpense;
  }

  const displayedEditing = open ? editingExpense : lastEditingRef.current;
  const title = displayedEditing ? m.expenses.editTitle : m.expenses.addTitle;

  const form =
    sessionKey > 0 ? (
      <AddExpenseForm
        key={sessionKey}
        group={group}
        editingExpense={displayedEditing}
        autoFocus={open}
        formId={formId}
        hideSubmitButton
        onPendingChange={setPending}
        onSaved={() => onOpenChange(false)}
      />
    ) : null;

  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
        <DrawerContent fullHeight className="pb-[env(safe-area-inset-bottom)]">
          <DrawerHeader className="flex-row items-center justify-between gap-3 pt-2 pb-2">
            <DrawerClose
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={m.common.cancel}
                  className="rounded-full"
                />
              }
            >
              <X aria-hidden="true" className="size-5" />
            </DrawerClose>
            <DrawerTitle className="sr-only">{title}</DrawerTitle>
            <Button
              type="submit"
              form={formId}
              disabled={!live || pending}
              className="rounded-full px-5"
            >
              {m.expenses.saveExpense}
            </Button>
          </DrawerHeader>
          <div className="flex-1 overflow-y-auto px-4 pt-2 pb-6">{form}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[90svh] overflow-x-hidden overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader className="flex-row items-center justify-between gap-3">
          <DialogClose
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={m.common.cancel}
                className="rounded-full"
              />
            }
          >
            <X aria-hidden="true" className="size-5" />
          </DialogClose>
          <DialogTitle className="sr-only">{title}</DialogTitle>
          <Button
            type="submit"
            form={formId}
            disabled={!live || pending}
            className="rounded-full px-5"
          >
            {m.expenses.saveExpense}
          </Button>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}
