import { useEffect, useMemo, useState } from "react";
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

const TWO_MEMBER_PRESETS: ReadonlyArray<[number, number]> = [
  [50, 50],
  [60, 40],
  [70, 30],
  [80, 20],
];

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
  const [pctInputs, setPctInputs] = useState<Record<string, string>>({});
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!settings || initialized) return;
    setCurrency(settings.currency);
    setSplitMode(settings.splitMode);
    const byId = new Map(
      settings.defaultShares.map((s) => [s.userId, s.percentage]),
    );
    const equal = equalPercentages(memberIds.length);
    const next: Record<string, string> = {};
    memberIds.forEach((id, i) => {
      next[id] = formatPct(byId.get(id) ?? equal[i]);
    });
    setPctInputs(next);
    setInitialized(true);
  }, [settings, initialized, memberIds]);

  const parsedShares = useMemo(
    () =>
      memberIds.map((userId) => ({
        userId,
        percentage: parsePctInput(pctInputs[userId] ?? "0") ?? 0,
      })),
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

  const handlePercentageChange = (userId: Id<"users">, value: string) => {
    setError(null);
    setPctInputs((prev) => {
      const next = { ...prev, [userId]: value };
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

  const applyPreset = (first: number, second: number) => {
    if (memberIds.length !== 2) return;
    setSplitMode("percentage");
    setError(null);
    setPctInputs({
      [memberIds[0]]: String(first),
      [memberIds[1]]: String(second),
    });
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (splitMode === "percentage" && totalBasisPoints !== 10_000) {
      setError(m.expenses.percentageSumError);
      return;
    }

    setPending(true);
    try {
      await updateSettings({
        groupId: group._id,
        currency,
        splitMode,
        ...(splitMode === "percentage" ? { defaultShares: parsedShares } : {}),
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
              {memberIds.length === 2 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    {m.expenses.presetsLabel}
                  </p>
                  <div className="flex flex-wrap gap-2">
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
                </div>
              )}

              <ul className="divide-y divide-dashed rounded-2xl border bg-background/50">
                {orderedMembers.map((member) => (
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
                      <span className="truncate font-semibold">
                        {member.name}
                      </span>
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
                        className="h-10 pr-7 text-right tabular-nums"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground"
                      >
                        %
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex items-center justify-between gap-2">
                {error ? (
                  <p className="text-xs text-destructive">{error}</p>
                ) : (
                  <span />
                )}
                <p
                  className={cn(
                    "text-sm font-semibold tabular-nums",
                    totalBasisPoints === 10_000
                      ? "text-primary"
                      : "text-destructive",
                  )}
                >
                  {m.expenses.totalPercentage(
                    formatPct(totalBasisPoints / 100),
                  )}
                </p>
              </div>
            </div>
          )}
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
