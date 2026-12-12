import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { useMutation } from "convex/react";
import { Check } from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { CURRENCIES, equalPercentages } from "#convex/lib/expenseMath";
import type { CurrencyCode, SplitMode } from "#convex/lib/expenseMath";
import { PersonAvatar } from "#/components/app/person-avatar";
import { RoutePending } from "#/components/app/route-status";
import { Button } from "#/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import type { Group } from "#/features/groups/members-panel";
import { useCachedQuery, useIsLive } from "#/features/offline/queries";
import { locale, m } from "#/i18n";
import { notifyError } from "#/lib/notify";
import {
  editSplitPart,
  editSplitPercentage,
  formatPct as formatPctLocale,
  parsePartInput,
  parsePctInput,
  partsToPercentages,
  percentagesToPartInputs,
} from "./split-editor-math";

const TWO_MEMBER_PRESETS: ReadonlyArray<[number, number]> = [
  [50, 50],
  [60, 40],
  [70, 30],
  [80, 20],
];

function formatPct(value: number): string {
  return formatPctLocale(value, locale);
}

export function ExpenseSettingsForm({ group }: { group: Group }) {
  const settings = useCachedQuery(api.expenses.settings, {
    groupId: group._id,
  });
  const updateSettings = useMutation(api.expenses.updateSettings);
  const navigate = useNavigate();
  const live = useIsLive();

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

  const [currency, setCurrency] = useState<CurrencyCode>("EUR");
  const [splitMode, setSplitMode] = useState<SplitMode>("equal");
  const [splitUnit, setSplitUnit] = useState<"percentage" | "parts">(
    "percentage",
  );
  const [pctInputs, setPctInputs] = useState<Record<string, string>>({});
  const [manualIds, setManualIds] = useState<Set<string>>(() => new Set());
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const splitErrorId = useId();
  const splitInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (!settings || initialized) return;
    setCurrency(settings.currency);
    setSplitMode(settings.splitMode);
    if (
      settings.splitMode === "percentage" &&
      settings.defaultSplitUnit === "parts" &&
      settings.defaultParts &&
      settings.defaultParts.length > 0
    ) {
      setSplitUnit("parts");
      const byId = new Map(
        settings.defaultParts.map((s) => [s.userId, s.parts]),
      );
      const next: Record<string, string> = {};
      memberIds.forEach((id) => {
        next[id] = formatPct(byId.get(id) ?? 0);
      });
      setPctInputs(next);
    } else {
      setSplitUnit("percentage");
      const byId = new Map(
        settings.defaultShares.map((s) => [s.userId, s.percentage]),
      );
      const equal = equalPercentages(memberIds.length);
      const next: Record<string, string> = {};
      memberIds.forEach((id, i) => {
        next[id] = formatPct(byId.get(id) ?? equal[i]);
      });
      setPctInputs(next);
    }
    setInitialized(true);
  }, [settings, initialized, memberIds]);

  const parsedShares = useMemo(() => {
    if (splitUnit === "parts") {
      return partsToPercentages(memberIds, new Set(memberIds), pctInputs).map(
        (p) => ({
          userId: p.userId as Id<"users">,
          percentage: p.percentage,
        }),
      );
    }
    return memberIds.map((userId) => ({
      userId,
      percentage: parsePctInput(pctInputs[userId] ?? "0") ?? 0,
    }));
  }, [splitUnit, memberIds, pctInputs]);

  const totalPartsSum = useMemo(
    () =>
      memberIds.reduce(
        (sum, id) => sum + (parsePartInput(pctInputs[id] ?? "0") ?? 0),
        0,
      ),
    [memberIds, pctInputs],
  );

  const totalBasisPoints = useMemo(
    () =>
      parsedShares.reduce((sum, s) => sum + Math.round(s.percentage * 100), 0),
    [parsedShares],
  );

  if (settings === undefined) {
    return <RoutePending />;
  }

  const handleUnitChange = (nextUnit: "percentage" | "parts") => {
    if (nextUnit === splitUnit) return;
    setError(null);
    const nextInputs =
      nextUnit === "parts"
        ? percentagesToPartInputs(
            memberIds,
            new Set(memberIds),
            parsedShares,
            locale,
          )
        : Object.fromEntries(
            parsedShares.map((s) => [s.userId, formatPct(s.percentage)]),
          );
    setSplitUnit(nextUnit);
    setPctInputs(nextInputs);
  };

  const handleValueChange = (userId: Id<"users">, value: string) => {
    setError(null);
    const next =
      splitUnit === "parts"
        ? editSplitPart(
            { includedIds: new Set(memberIds), manualIds, pctInputs },
            userId,
            value,
          )
        : editSplitPercentage(
            {
              includedIds: new Set(memberIds),
              manualIds,
              pctInputs,
            },
            memberIds,
            userId,
            value,
            locale,
          );
    setManualIds(next.manualIds);
    setPctInputs(next.pctInputs);
  };

  const applyPreset = (first: number, second: number) => {
    if (memberIds.length !== 2) return;
    setSplitMode("percentage");
    setError(null);
    setManualIds(new Set());
    const presetShares = [
      { userId: memberIds[0], percentage: first },
      { userId: memberIds[1], percentage: second },
    ];
    setPctInputs(
      splitUnit === "parts"
        ? percentagesToPartInputs(
            memberIds,
            new Set(memberIds),
            presetShares,
            locale,
          )
        : {
            [memberIds[0]]: String(first),
            [memberIds[1]]: String(second),
          },
    );
  };

  const focusInvalidSplitInput = () => {
    const targetId = memberIds.find((id) => manualIds.has(id)) ?? memberIds[0];
    const input = targetId ? splitInputRefs.current[targetId] : null;
    if (input) {
      input.scrollIntoView({ block: "center", behavior: "smooth" });
      input.focus();
    }
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (splitMode === "percentage") {
      if (splitUnit === "parts" && totalPartsSum <= 0) {
        setError(m.expenses.partsSumError);
        focusInvalidSplitInput();
        return;
      }
      if (splitUnit === "percentage" && totalBasisPoints !== 10_000) {
        setError(m.expenses.percentageSumError);
        focusInvalidSplitInput();
        return;
      }
    }

    setPending(true);
    try {
      const parsedParts = memberIds.map((userId) => ({
        userId,
        parts: parsePartInput(pctInputs[userId] ?? "0") ?? 0,
      }));
      await updateSettings({
        groupId: group._id,
        currency,
        splitMode,
        ...(splitMode === "percentage"
          ? splitUnit === "parts"
            ? {
                defaultSplitUnit: "parts" as const,
                defaultParts: parsedParts,
                defaultShares: parsedShares,
              }
            : {
                defaultSplitUnit: "percentage" as const,
                defaultShares: parsedShares,
              }
          : {}),
      });
      await navigate({
        to: "/groups/$groupId",
        params: { groupId: group._id },
        search: { tab: "expenses" },
      });
    } catch (err) {
      notifyError(err);
    } finally {
      setPending(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      className="flex flex-col gap-6"
    >
      <p className="text-sm text-muted-foreground">{m.expenses.settingsHint}</p>

      {/* Default split selection */}
      <Card>
        <CardHeader>
          <CardTitle>{m.expenses.defaultSplitTitle}</CardTitle>
          <CardDescription>{m.expenses.defaultSplitHint}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            role="radiogroup"
            aria-label={m.expenses.defaultSplitTitle}
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <button
              type="button"
              role="radio"
              aria-checked={splitMode === "equal"}
              disabled={!live || pending}
              onClick={() => {
                setSplitMode("equal");
                setError(null);
              }}
              className={cn(
                "flex flex-col items-start gap-0.5 rounded-2xl border px-4 py-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                splitMode === "equal"
                  ? "border-primary bg-secondary text-secondary-foreground"
                  : "border-border bg-card text-foreground hover:bg-accent",
              )}
            >
              <span className="text-sm font-semibold">
                {m.expenses.splitEqual}
              </span>
              <span className="text-xs text-muted-foreground">
                {m.expenses.splitEqualHint}
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={splitMode === "percentage"}
              disabled={!live || pending}
              onClick={() => {
                setSplitMode("percentage");
                setError(null);
              }}
              className={cn(
                "flex flex-col items-start gap-0.5 rounded-2xl border px-4 py-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                splitMode === "percentage"
                  ? "border-primary bg-secondary text-secondary-foreground"
                  : "border-border bg-card text-foreground hover:bg-accent",
              )}
            >
              <span className="text-sm font-semibold">
                {m.expenses.splitCustom}
              </span>
              <span className="text-xs text-muted-foreground">
                {m.expenses.splitCustomHint}
              </span>
            </button>
          </div>

          {splitMode === "percentage" && (
            <div className="space-y-4 border-t border-dashed pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {memberIds.length === 2 && (
                  <div className="flex flex-wrap gap-1.5">
                    {TWO_MEMBER_PRESETS.map(([first, second]) => (
                      <Button
                        key={`${first}-${second}`}
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!live || pending}
                        onClick={() => applyPreset(first, second)}
                      >
                        {first}/{second}
                      </Button>
                    ))}
                  </div>
                )}

                <div
                  role="radiogroup"
                  aria-label={m.expenses.splitUnitLabel}
                  className="ml-auto inline-flex rounded-xl border border-border bg-muted/60 p-1"
                >
                  {(
                    [
                      ["parts", m.expenses.splitUnitParts],
                      ["percentage", m.expenses.splitUnitPercent],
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

              <ul className="divide-y divide-dashed rounded-2xl border bg-background/50">
                {orderedMembers.map((member) => {
                  const isManual = manualIds.has(member.userId);
                  const computedPct =
                    parsedShares.find((s) => s.userId === member.userId)
                      ?.percentage ?? 0;
                  return (
                    <li
                      key={member.userId}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <PersonAvatar
                          name={member.name}
                          image={member.image}
                          className="size-9"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">
                            {member.name}
                          </span>
                          {splitUnit === "parts" && (
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {formatPct(computedPct)} %
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="relative w-24 shrink-0">
                        <Input
                          ref={(el) => {
                            splitInputRefs.current[member.userId] = el;
                          }}
                          type="text"
                          inputMode="decimal"
                          aria-label={
                            splitUnit === "parts"
                              ? m.expenses.sharesFor(member.name)
                              : m.expenses.percentageFor(member.name)
                          }
                          aria-invalid={error !== null || undefined}
                          aria-describedby={error ? splitErrorId : undefined}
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
                            handleValueChange(member.userId, event.target.value)
                          }
                          disabled={!live || pending}
                          className={cn(
                            "h-10 text-right tabular-nums",
                            splitUnit === "percentage" ? "pr-7" : "pr-3",
                            isManual
                              ? "border-primary bg-background font-semibold text-foreground"
                              : "border-dashed bg-muted/40 text-muted-foreground",
                          )}
                        />
                        {splitUnit === "percentage" && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground"
                          >
                            %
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
                    "text-sm font-semibold tabular-nums",
                    (
                      splitUnit === "parts"
                        ? totalPartsSum > 0
                        : totalBasisPoints === 10_000
                    )
                      ? "text-primary"
                      : "text-destructive",
                  )}
                >
                  {splitUnit === "parts"
                    ? m.expenses.totalParts(formatPct(totalPartsSum))
                    : m.expenses.totalPercentage(
                        formatPct(totalBasisPoints / 100),
                      )}
                </p>
              </div>
              {error && (
                <p id={splitErrorId} className="text-xs text-destructive">
                  {error}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Currency selection */}
      <Card>
        <CardHeader>
          <CardTitle>{m.expenses.currencyTitle}</CardTitle>
          <CardDescription>{m.expenses.currencyHint}</CardDescription>
        </CardHeader>
        <CardContent>
          <div
            role="radiogroup"
            aria-label={m.expenses.currencyTitle}
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            {CURRENCIES.map((code) => {
              const selected = currency === code;
              return (
                <button
                  key={code}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={!live || pending}
                  onClick={() => setCurrency(code)}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                    selected
                      ? "border-primary bg-secondary text-secondary-foreground"
                      : "border-border bg-card text-foreground hover:bg-accent",
                  )}
                >
                  <span>{m.expenses.currencies[code]}</span>
                  {selected && (
                    <Check
                      aria-hidden="true"
                      className="size-4 shrink-0 text-primary"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button
          type="submit"
          size="lg"
          disabled={!live || pending}
          className="w-full sm:w-auto"
        >
          <Check aria-hidden="true" />
          {m.common.save}
        </Button>
      </div>
    </form>
  );
}
