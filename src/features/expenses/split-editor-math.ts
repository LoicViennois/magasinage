import {
  equalPercentages,
  formatEditableAmount,
  parseAmountToMinor,
  splitAmountMinor,
} from "#convex/lib/expenseMath";

const TOTAL_BASIS_POINTS = 10_000;

export type SplitUnit = "parts" | "percentage" | "amount";

export function roundPct(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatPct(value: number, locale: string): string {
  const rounded = roundPct(value);
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toLocaleString(locale, { maximumFractionDigits: 2 });
}

export function parsePctInput(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return 0;
  if (!/^\d+(?:\.\d{0,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  return num;
}

export function parsePartInput(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return 0;
  if (!/^\d+(?:\.\d{0,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 10_000) return null;
  return num;
}

export function parseSplitAmountMinor(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (!cleaned) return 0;
  if (cleaned === "0" || /^0(?:\.0{0,2})?$/.test(cleaned)) return 0;
  return parseAmountToMinor(cleaned);
}

/**
 * Distributes integer units equally across `count` slots, assigning any
 * remainder +1 to the earliest slots.
 */
export function distributeInteger(total: number, count: number): Array<number> {
  if (count <= 0) return [];
  const clamped = Math.max(0, Math.round(total));
  const base = Math.floor(clamped / count);
  const remainder = clamped - base * count;
  return Array.from({ length: count }, (_, i) =>
    i < remainder ? base + 1 : base,
  );
}

export function distributeBasisPoints(
  totalBp: number,
  count: number,
): Array<number> {
  return distributeInteger(totalBp, count);
}

export type SplitEditorState = {
  includedIds: Set<string>;
  manualIds: Set<string>;
  pctInputs: Record<string, string>;
};

function sumManualBasisPoints(
  memberIds: ReadonlyArray<string>,
  includedIds: ReadonlySet<string>,
  manualIds: ReadonlySet<string>,
  pctInputs: Record<string, string>,
): number {
  let sum = 0;
  for (const id of memberIds) {
    if (!includedIds.has(id) || !manualIds.has(id)) continue;
    const parsed = parsePctInput(pctInputs[id] ?? "0");
    if (parsed !== null) {
      sum += Math.round(parsed * 100);
    }
  }
  return sum;
}

function sumManualMinor(
  memberIds: ReadonlyArray<string>,
  includedIds: ReadonlySet<string>,
  manualIds: ReadonlySet<string>,
  amountInputs: Record<string, string>,
): number {
  let sum = 0;
  for (const id of memberIds) {
    if (!includedIds.has(id) || !manualIds.has(id)) continue;
    const parsed = parseSplitAmountMinor(amountInputs[id] ?? "0");
    if (parsed !== null) {
      sum += parsed;
    }
  }
  return sum;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

/**
 * Converts percentage shares into clean human-readable parts:
 * - Equal active shares -> "1" each
 * - Clean ratios (e.g. 60/40 -> 3/2, 70/30 -> 7/3, 25/25/50 -> 1/1/2)
 * - Fallback: percentage values directly.
 */
export function percentagesToPartInputs(
  memberIds: ReadonlyArray<string>,
  includedIds: ReadonlySet<string>,
  percentages: ReadonlyArray<{ userId: string; percentage: number }>,
  locale: string,
): Record<string, string> {
  const byId = new Map(percentages.map((p) => [p.userId, p.percentage]));
  const activeIds = memberIds.filter((id) => includedIds.has(id));
  const result: Record<string, string> = {};

  if (activeIds.length === 0) {
    for (const id of memberIds) result[id] = "0";
    return result;
  }

  const eq = equalPercentages(activeIds.length);
  const isEqual = activeIds.every(
    (id, i) => Math.abs((byId.get(id) ?? 0) - eq[i]) <= 0.02,
  );
  if (isEqual) {
    for (const id of memberIds) {
      result[id] = includedIds.has(id) ? "1" : "0";
    }
    return result;
  }

  const activeBps = activeIds.map((id) =>
    Math.max(0, Math.round((byId.get(id) ?? 0) * 100)),
  );
  const positiveBps = activeBps.filter((bp) => bp > 0);
  const divisor = positiveBps.reduce((acc, bp) => gcd(acc, bp), 0) || 1;
  const reduced = activeBps.map((bp) => bp / divisor);
  const maxReduced = Math.max(...reduced, 0);

  if (maxReduced > 0 && maxReduced <= 100) {
    const reducedById = new Map<string, number>();
    activeIds.forEach((id, i) => reducedById.set(id, reduced[i]));
    for (const id of memberIds) {
      result[id] = includedIds.has(id) ? String(reducedById.get(id) ?? 0) : "0";
    }
    return result;
  }

  for (const id of memberIds) {
    result[id] = includedIds.has(id)
      ? formatPct(byId.get(id) ?? 0, locale)
      : "0";
  }
  return result;
}

/**
 * Converts part inputs to exact percentages summing to 100% (10_000 bp) via
 * Largest Remainder Method.
 */
export function partsToPercentages(
  memberIds: ReadonlyArray<string>,
  includedIds: ReadonlySet<string>,
  partInputs: Record<string, string>,
): Array<{ userId: string; percentage: number }> {
  const weights = memberIds.map((id) => {
    if (!includedIds.has(id)) return 0;
    return parsePartInput(partInputs[id] ?? "0") ?? 0;
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  if (totalWeight <= 0) {
    return memberIds.map((userId) => ({ userId, percentage: 0 }));
  }
  const bps = splitAmountMinor(TOTAL_BASIS_POINTS, weights);
  return memberIds.map((userId, i) => ({
    userId,
    percentage: bps[i] / 100,
  }));
}

/**
 * Converts amount inputs (in currency units) to exact percentages summing to
 * 100% (10_000 bp) via Largest Remainder Method.
 */
export function amountsToPercentages(
  memberIds: ReadonlyArray<string>,
  includedIds: ReadonlySet<string>,
  amountInputs: Record<string, string>,
): Array<{ userId: string; percentage: number }> {
  const minors = memberIds.map((id) => {
    if (!includedIds.has(id)) return 0;
    return parseSplitAmountMinor(amountInputs[id] ?? "0") ?? 0;
  });
  const totalMinor = minors.reduce((sum, m) => sum + m, 0);
  if (totalMinor <= 0) {
    return memberIds.map((userId) => ({ userId, percentage: 0 }));
  }
  const bps = splitAmountMinor(TOTAL_BASIS_POINTS, minors);
  return memberIds.map((userId, i) => ({
    userId,
    percentage: bps[i] / 100,
  }));
}

/**
 * Resolves percentages when converting between split units (e.g. leaving `€`
 * mode while the expense amount is still empty / 0). Falls back to `fallback`
 * re-normalized across `includedIds`, or equal shares across `includedIds` if
 * no positive weights exist, so switching units never zeroes out active shares.
 */
export function resolvePercentagesForUnitSwitch(
  memberIds: ReadonlyArray<string>,
  includedIds: ReadonlySet<string>,
  current: ReadonlyArray<{ userId: string; percentage: number }>,
  fallback: ReadonlyArray<{ userId: string; percentage: number }> = [],
): Array<{ userId: string; percentage: number }> {
  const activeIds = memberIds.filter((id) => includedIds.has(id));
  if (activeIds.length === 0) {
    return memberIds.map((userId) => ({ userId, percentage: 0 }));
  }

  const currentTotal = current.reduce(
    (sum, p) =>
      includedIds.has(p.userId) ? sum + Math.max(0, p.percentage) : sum,
    0,
  );
  if (currentTotal > 0) {
    return current.map((p) => ({
      userId: p.userId,
      percentage: includedIds.has(p.userId) ? p.percentage : 0,
    }));
  }

  const fallbackById = new Map(fallback.map((p) => [p.userId, p.percentage]));
  const fallbackWeights = memberIds.map((id) =>
    includedIds.has(id) ? Math.max(0, fallbackById.get(id) ?? 0) : 0,
  );
  const activeFallbackWeights = activeIds.map((id) =>
    Math.max(0, fallbackById.get(id) ?? 0),
  );
  const fallbackTotal = fallbackWeights.reduce((sum, w) => sum + w, 0);
  if (fallbackTotal > 0) {
    const minActive = Math.min(...activeFallbackWeights);
    const maxActive = Math.max(...activeFallbackWeights);
    // Preserve clean equal splits even when rounding previously added 0.01% to the first slot.
    if (minActive > 0 && maxActive - minActive <= 0.02) {
      const equal = equalPercentages(activeIds.length);
      const equalById = new Map<string, number>();
      activeIds.forEach((id, i) => equalById.set(id, equal[i] ?? 0));
      return memberIds.map((userId) => ({
        userId,
        percentage: equalById.get(userId) ?? 0,
      }));
    }
    const bps = splitAmountMinor(TOTAL_BASIS_POINTS, fallbackWeights);
    return memberIds.map((userId, i) => ({
      userId,
      percentage: bps[i] / 100,
    }));
  }

  const equal = equalPercentages(activeIds.length);
  const equalById = new Map<string, number>();
  activeIds.forEach((id, i) => equalById.set(id, equal[i] ?? 0));
  return memberIds.map((userId) => ({
    userId,
    percentage: equalById.get(userId) ?? 0,
  }));
}

/**
 * Converts percentage shares into editable currency amount inputs summing to
 * `totalMinor` (or "0" when `totalMinor` is null/0).
 */
export function percentagesToAmountInputs(
  memberIds: ReadonlyArray<string>,
  includedIds: ReadonlySet<string>,
  percentages: ReadonlyArray<{ userId: string; percentage: number }>,
  totalMinor: number | null,
  locale: string,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!totalMinor || totalMinor <= 0) {
    for (const id of memberIds) {
      result[id] = formatEditableAmount(0, locale);
    }
    return result;
  }
  const byId = new Map(percentages.map((p) => [p.userId, p.percentage]));
  const weights = memberIds.map((id) =>
    includedIds.has(id) ? Math.max(0, byId.get(id) ?? 0) : 0,
  );
  const weightSum = weights.reduce((sum, w) => sum + w, 0);
  const parts =
    weightSum > 0
      ? splitAmountMinor(totalMinor, weights)
      : memberIds.map(() => 0);
  memberIds.forEach((id, i) => {
    result[id] = formatEditableAmount(parts[i], locale);
  });
  return result;
}

/**
 * Checks or unchecks a member in percentage mode.
 */
export function toggleSplitMember(
  state: SplitEditorState,
  memberIds: ReadonlyArray<string>,
  userId: string,
  checked: boolean,
  locale: string,
): SplitEditorState {
  const includedIds = new Set(state.includedIds);
  const manualIds = new Set(state.manualIds);
  const pctInputs: Record<string, string> = { ...state.pctInputs };

  if (checked) {
    includedIds.add(userId);
    manualIds.delete(userId);
  } else {
    includedIds.delete(userId);
    manualIds.delete(userId);
    pctInputs[userId] = "0";
  }

  const activeIds = memberIds.filter((id) => includedIds.has(id));
  if (activeIds.length === 0) {
    for (const id of memberIds) {
      pctInputs[id] = "0";
    }
    return { includedIds, manualIds: new Set(), pctInputs };
  }

  const autoIds = activeIds.filter((id) => !manualIds.has(id));
  if (autoIds.length > 0) {
    const manualBp = sumManualBasisPoints(
      memberIds,
      includedIds,
      manualIds,
      pctInputs,
    );
    const sharesBp = distributeBasisPoints(
      TOTAL_BASIS_POINTS - manualBp,
      autoIds.length,
    );
    autoIds.forEach((id, i) => {
      pctInputs[id] = formatPct(sharesBp[i] / 100, locale);
    });
  } else {
    manualIds.clear();
    const sharesBp = distributeBasisPoints(
      TOTAL_BASIS_POINTS,
      activeIds.length,
    );
    activeIds.forEach((id, i) => {
      pctInputs[id] = formatPct(sharesBp[i] / 100, locale);
    });
  }

  return { includedIds, manualIds, pctInputs };
}

/**
 * Updates a member's percentage input, marks it manual, and redistributes the
 * remaining percentage across untouched checked members.
 */
export function editSplitPercentage(
  state: SplitEditorState,
  memberIds: ReadonlyArray<string>,
  userId: string,
  rawValue: string,
  locale: string,
): SplitEditorState {
  const includedIds = new Set(state.includedIds);
  const manualIds = new Set(state.manualIds);
  const pctInputs: Record<string, string> = {
    ...state.pctInputs,
    [userId]: rawValue,
  };

  manualIds.add(userId);

  const parsed = parsePctInput(rawValue);
  if (parsed === null) {
    return { includedIds, manualIds, pctInputs };
  }

  const autoOthers = memberIds.filter(
    (id) => id !== userId && includedIds.has(id) && !manualIds.has(id),
  );
  if (autoOthers.length === 0) {
    return { includedIds, manualIds, pctInputs };
  }

  const manualBp = sumManualBasisPoints(
    memberIds,
    includedIds,
    manualIds,
    pctInputs,
  );
  const sharesBp = distributeBasisPoints(
    TOTAL_BASIS_POINTS - manualBp,
    autoOthers.length,
  );
  autoOthers.forEach((id, i) => {
    pctInputs[id] = formatPct(sharesBp[i] / 100, locale);
  });

  return { includedIds, manualIds, pctInputs };
}

/**
 * Checks or unchecks a member in parts mode.
 */
export function togglePartsMember(
  state: SplitEditorState,
  userId: string,
  checked: boolean,
): SplitEditorState {
  const includedIds = new Set(state.includedIds);
  const manualIds = new Set(state.manualIds);
  const pctInputs: Record<string, string> = { ...state.pctInputs };

  if (checked) {
    includedIds.add(userId);
    manualIds.delete(userId);
    pctInputs[userId] = "1";
  } else {
    includedIds.delete(userId);
    manualIds.delete(userId);
    pctInputs[userId] = "0";
  }

  return { includedIds, manualIds, pctInputs };
}

/**
 * Updates a member's part count and marks it manual.
 */
export function editSplitPart(
  state: SplitEditorState,
  userId: string,
  rawValue: string,
): SplitEditorState {
  const includedIds = new Set(state.includedIds);
  const manualIds = new Set(state.manualIds);
  manualIds.add(userId);
  return {
    includedIds,
    manualIds,
    pctInputs: { ...state.pctInputs, [userId]: rawValue },
  };
}

/**
 * Checks or unchecks a member in amount (€) mode, redistributing `totalMinor`
 * across remaining auto members.
 */
export function toggleAmountMember(
  state: SplitEditorState,
  memberIds: ReadonlyArray<string>,
  userId: string,
  checked: boolean,
  totalMinor: number | null,
  locale: string,
): SplitEditorState {
  const includedIds = new Set(state.includedIds);
  const manualIds = new Set(state.manualIds);
  const pctInputs: Record<string, string> = { ...state.pctInputs };

  if (checked) {
    includedIds.add(userId);
    manualIds.delete(userId);
  } else {
    includedIds.delete(userId);
    manualIds.delete(userId);
    pctInputs[userId] = formatEditableAmount(0, locale);
  }

  const activeIds = memberIds.filter((id) => includedIds.has(id));
  if (activeIds.length === 0 || !totalMinor || totalMinor <= 0) {
    for (const id of memberIds) {
      if (!includedIds.has(id) || !manualIds.has(id)) {
        pctInputs[id] = formatEditableAmount(0, locale);
      }
    }
    return {
      includedIds,
      manualIds: activeIds.length === 0 ? new Set() : manualIds,
      pctInputs,
    };
  }

  const autoIds = activeIds.filter((id) => !manualIds.has(id));
  if (autoIds.length > 0) {
    const manualTotal = sumManualMinor(
      memberIds,
      includedIds,
      manualIds,
      pctInputs,
    );
    const shares = distributeInteger(totalMinor - manualTotal, autoIds.length);
    autoIds.forEach((id, i) => {
      pctInputs[id] = formatEditableAmount(shares[i], locale);
    });
  } else {
    manualIds.clear();
    const shares = distributeInteger(totalMinor, activeIds.length);
    activeIds.forEach((id, i) => {
      pctInputs[id] = formatEditableAmount(shares[i], locale);
    });
  }

  return { includedIds, manualIds, pctInputs };
}

/**
 * Updates a member's currency amount input, marks it manual, and redistributes
 * the remaining amount across untouched checked members.
 */
export function editSplitAmount(
  state: SplitEditorState,
  memberIds: ReadonlyArray<string>,
  userId: string,
  rawValue: string,
  totalMinor: number | null,
  locale: string,
): SplitEditorState {
  const includedIds = new Set(state.includedIds);
  const manualIds = new Set(state.manualIds);
  const pctInputs: Record<string, string> = {
    ...state.pctInputs,
    [userId]: rawValue,
  };

  manualIds.add(userId);

  const parsed = parseSplitAmountMinor(rawValue);
  if (parsed === null || !totalMinor || totalMinor <= 0) {
    return { includedIds, manualIds, pctInputs };
  }

  const autoOthers = memberIds.filter(
    (id) => id !== userId && includedIds.has(id) && !manualIds.has(id),
  );
  if (autoOthers.length === 0) {
    return { includedIds, manualIds, pctInputs };
  }

  const manualTotal = sumManualMinor(
    memberIds,
    includedIds,
    manualIds,
    pctInputs,
  );
  const shares = distributeInteger(totalMinor - manualTotal, autoOthers.length);
  autoOthers.forEach((id, i) => {
    pctInputs[id] = formatEditableAmount(shares[i], locale);
  });

  return { includedIds, manualIds, pctInputs };
}

/**
 * Recomputes auto members' amounts when the overall expense amount changes
 * while in amount (€) mode. When `preferPreserved` is true (default: when no
 * member has been manually edited in € mode) and `preservedPercentages` is
 * provided, distributes `totalMinor` proportionally to those percentages
 * instead of locking previous € figures or flattening to equal shares.
 */
export function syncAmountsToTotal(
  state: SplitEditorState,
  memberIds: ReadonlyArray<string>,
  totalMinor: number | null,
  locale: string,
  preservedPercentages?: ReadonlyArray<{ userId: string; percentage: number }>,
  preferPreserved: boolean = state.manualIds.size === 0,
): SplitEditorState {
  const pctInputs: Record<string, string> = { ...state.pctInputs };
  const autoIds = memberIds.filter(
    (id) => state.includedIds.has(id) && !state.manualIds.has(id),
  );
  if (autoIds.length === 0) {
    return state;
  }
  if (!totalMinor || totalMinor <= 0) {
    for (const id of autoIds) {
      pctInputs[id] = formatEditableAmount(0, locale);
    }
    return { ...state, pctInputs };
  }
  if (
    preferPreserved &&
    preservedPercentages &&
    preservedPercentages.length > 0
  ) {
    const activeTotal = preservedPercentages
      .filter((p) => state.includedIds.has(p.userId))
      .reduce((sum, p) => sum + Math.max(0, p.percentage), 0);
    if (activeTotal > 0) {
      return {
        ...state,
        pctInputs: percentagesToAmountInputs(
          memberIds,
          state.includedIds,
          preservedPercentages,
          totalMinor,
          locale,
        ),
      };
    }
  }
  const manualTotal = sumManualMinor(
    memberIds,
    state.includedIds,
    state.manualIds,
    pctInputs,
  );
  const shares = distributeInteger(totalMinor - manualTotal, autoIds.length);
  autoIds.forEach((id, i) => {
    pctInputs[id] = formatEditableAmount(shares[i], locale);
  });
  return { ...state, pctInputs };
}

/**
 * Resets all currently checked members (or all members if none are checked)
 * to equal values for the active unit and clears manual edits.
 */
export function setEqualSplit(
  memberIds: ReadonlyArray<string>,
  includedIds: ReadonlySet<string>,
  locale: string,
  unit: SplitUnit = "percentage",
  totalMinor: number | null = null,
): SplitEditorState {
  const targetIncluded =
    includedIds.size > 0 ? new Set(includedIds) : new Set(memberIds);
  const activeIds = memberIds.filter((id) => targetIncluded.has(id));
  const pctInputs: Record<string, string> = {};

  if (unit === "parts") {
    for (const id of memberIds) {
      pctInputs[id] = targetIncluded.has(id) ? "1" : "0";
    }
  } else if (unit === "amount") {
    const shares =
      totalMinor && totalMinor > 0
        ? distributeInteger(totalMinor, activeIds.length)
        : activeIds.map(() => 0);
    const byId = new Map<string, number>();
    activeIds.forEach((id, i) => byId.set(id, shares[i] ?? 0));
    for (const id of memberIds) {
      pctInputs[id] = formatEditableAmount(byId.get(id) ?? 0, locale);
    }
  } else {
    const equal = equalPercentages(activeIds.length);
    const byId = new Map<string, number>();
    activeIds.forEach((id, i) => byId.set(id, equal[i] ?? 0));
    for (const id of memberIds) {
      pctInputs[id] = formatPct(byId.get(id) ?? 0, locale);
    }
  }

  return {
    includedIds: targetIncluded,
    manualIds: new Set(),
    pctInputs,
  };
}
