export const CURRENCIES = ["EUR", "CAD", "USD", "CHF", "GBP"] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];
export const DEFAULT_CURRENCY: CurrencyCode = "EUR";

export type SplitMode = "equal" | "percentage";
export type ExpenseSplitMode = SplitMode | "amount";

export const MAX_EXPENSE_AMOUNT_MINOR = 100_000_000; // 1,000,000.00
export const EXPENSES_PAGE_SIZE = 500;

/** Everyday French expense labels suggested alongside group history and stores. */
export const COMMON_EXPENSE_LABELS: ReadonlyArray<string> = [
  "Courses",
  "Boulangerie",
  "Supermarché",
  "Marché",
  "Pharmacie",
  "Restaurant",
  "Essence",
  "Loyer",
  "Électricité",
  "Internet",
  "Transport",
  "Loisirs",
];

/**
 * Splits `amountMinor` (integer minor units, e.g. cents) proportionally to
 * non-negative `weights` using the Largest Remainder Method (Hamilton's method).
 * Guarantees the returned integers sum strictly to `amountMinor`.
 */
export function splitAmountMinor(
  amountMinor: number,
  weights: ReadonlyArray<number>,
): Array<number> {
  if (!Number.isInteger(amountMinor) || amountMinor < 0) {
    throw new RangeError("amountMinor must be a non-negative integer.");
  }
  if (weights.length === 0) {
    throw new RangeError("weights must not be empty.");
  }
  const scaled = weights.map((w) => {
    if (!Number.isFinite(w) || w < 0) {
      throw new RangeError("weights must be finite non-negative numbers.");
    }
    return Math.round(w * 100);
  });
  const totalWeight = scaled.reduce((sum, w) => sum + w, 0);
  if (totalWeight <= 0) {
    throw new RangeError("total weight must be positive.");
  }

  const shares: Array<number> = [];
  const remainders: Array<{ index: number; remainder: number }> = [];
  let allocated = 0;

  for (let i = 0; i < scaled.length; i++) {
    const numerator = amountMinor * scaled[i];
    const base = Math.floor(numerator / totalWeight);
    const remainder = numerator % totalWeight;
    shares.push(base);
    remainders.push({ index: i, remainder });
    allocated += base;
  }

  const leftover = amountMinor - allocated;
  remainders.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let i = 0; i < leftover; i++) {
    shares[remainders[i].index] += 1;
  }

  return shares;
}

/**
 * Returns `count` equal percentages summing strictly to 100 (up to 2 decimals).
 */
export function equalPercentages(count: number): Array<number> {
  if (count <= 0) {
    return [];
  }
  const basisPoints = splitAmountMinor(10_000, Array<number>(count).fill(1));
  return basisPoints.map((bp) => bp / 100);
}

export type BalanceEntry = {
  paidBy: string;
  amountMinor: number;
  splits: ReadonlyArray<{ userId: string; amountMinor: number }>;
};

/**
 * Computes net balance in minor units for every member (and any participant
 * referenced by `entries`). Positive = owed money, negative = owes money.
 */
export function computeBalances(
  memberIds: ReadonlyArray<string>,
  entries: ReadonlyArray<BalanceEntry>,
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const id of memberIds) {
    balances[id] = 0;
  }
  for (const entry of entries) {
    balances[entry.paidBy] = (balances[entry.paidBy] ?? 0) + entry.amountMinor;
    for (const split of entry.splits) {
      balances[split.userId] =
        (balances[split.userId] ?? 0) - split.amountMinor;
    }
  }
  return balances;
}

export type SettlementTransfer = {
  fromUserId: string;
  toUserId: string;
  amountMinor: number;
};

const MAX_EXACT_SETTLEMENT_PARTICIPANTS = 12;

function settleSubsetGreedily(
  balances: ReadonlyArray<{ userId: string; balanceMinor: number }>,
): Array<SettlementTransfer> {
  let activeDebtors = balances
    .filter((b) => b.balanceMinor < 0)
    .map((b) => ({ userId: b.userId, amount: -b.balanceMinor }));
  let activeCreditors = balances
    .filter((b) => b.balanceMinor > 0)
    .map((b) => ({ userId: b.userId, amount: b.balanceMinor }));

  const transfers: Array<SettlementTransfer> = [];
  while (activeDebtors.length > 0 && activeCreditors.length > 0) {
    activeDebtors.sort(
      (a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId),
    );
    activeCreditors.sort(
      (a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId),
    );
    const debtor = activeDebtors[0];
    const creditor = activeCreditors[0];
    const transfer = Math.min(debtor.amount, creditor.amount);
    transfers.push({
      fromUserId: debtor.userId,
      toUserId: creditor.userId,
      amountMinor: transfer,
    });
    debtor.amount -= transfer;
    creditor.amount -= transfer;
    if (debtor.amount === 0) {
      activeDebtors = activeDebtors.slice(1);
    }
    if (creditor.amount === 0) {
      activeCreditors = activeCreditors.slice(1);
    }
  }
  return transfers;
}

/**
 * Computes a minimal-transfer set of reimbursements that brings every member's
 * balance to 0:
 * 1. Cancels exact opposite debtor/creditor pairs (always preserves optimality).
 * 2. Partitions remaining non-zero balances into the maximum number of disjoint
 *    zero-sum subsets via bitmask DP (up to 12 remaining balances), then settles
 *    each irreducible subset greedily. Falls back to greedy for larger groups.
 */
export function computeOptimalSettlements(
  balances: ReadonlyArray<{ userId: string; balanceMinor: number }>,
): Array<SettlementTransfer> {
  const creditors = balances
    .filter((b) => b.balanceMinor > 0)
    .map((b) => ({ userId: b.userId, amount: b.balanceMinor }))
    .sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));

  const debtors = balances
    .filter((b) => b.balanceMinor < 0)
    .map((b) => ({ userId: b.userId, amount: -b.balanceMinor }))
    .sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId));

  const transfers: Array<SettlementTransfer> = [];

  // Phase 1: exact-pair cancellation reduces N while always preserving optimality.
  for (const debtor of debtors) {
    if (debtor.amount === 0) continue;
    const matchIndex = creditors.findIndex((c) => c.amount === debtor.amount);
    if (matchIndex !== -1) {
      const creditor = creditors[matchIndex];
      transfers.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amountMinor: debtor.amount,
      });
      debtor.amount = 0;
      creditor.amount = 0;
    }
  }

  const remaining: Array<{ userId: string; balanceMinor: number }> = [
    ...creditors
      .filter((c) => c.amount > 0)
      .map((c) => ({ userId: c.userId, balanceMinor: c.amount })),
    ...debtors
      .filter((d) => d.amount > 0)
      .map((d) => ({ userId: d.userId, balanceMinor: -d.amount })),
  ];

  if (remaining.length > 0) {
    const totalSum = remaining.reduce((sum, b) => sum + b.balanceMinor, 0);
    if (
      totalSum === 0 &&
      remaining.length <= MAX_EXACT_SETTLEMENT_PARTICIPANTS
    ) {
      const n = remaining.length;
      const maskCount = 1 << n;
      const fullMask = maskCount - 1;
      const subsetSum = new Float64Array(maskCount);
      for (let mask = 1; mask <= fullMask; mask++) {
        const lsb = mask & -mask;
        const bit = Math.clz32(lsb) ^ 31;
        subsetSum[mask] = subsetSum[mask ^ lsb] + remaining[bit].balanceMinor;
      }

      const dp = new Int8Array(maskCount);
      const splitMask = new Int32Array(maskCount);
      for (let mask = 1; mask <= fullMask; mask++) {
        if (subsetSum[mask] !== 0) continue;
        dp[mask] = 1;
        splitMask[mask] = mask;
        const lsb = mask & -mask;
        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
          if ((sub & lsb) === 0 || subsetSum[sub] !== 0) continue;
          const candidate = dp[sub] + dp[mask ^ sub];
          if (candidate > dp[mask]) {
            dp[mask] = candidate;
            splitMask[mask] = sub;
          }
        }
      }

      const subsets: Array<number> = [];
      const stack = [fullMask];
      while (stack.length > 0) {
        const current = stack.pop()!;
        const sub = splitMask[current];
        if (sub === current) {
          subsets.push(current);
        } else {
          stack.push(sub, current ^ sub);
        }
      }

      for (const mask of subsets) {
        const subsetMembers: Array<{ userId: string; balanceMinor: number }> =
          [];
        for (let i = 0; i < n; i++) {
          if ((mask & (1 << i)) !== 0) {
            subsetMembers.push(remaining[i]);
          }
        }
        transfers.push(...settleSubsetGreedily(subsetMembers));
      }
    } else {
      transfers.push(...settleSubsetGreedily(remaining));
    }
  }

  transfers.sort(
    (a, b) =>
      b.amountMinor - a.amountMinor ||
      a.fromUserId.localeCompare(b.fromUserId) ||
      a.toUserId.localeCompare(b.toUserId),
  );
  return transfers;
}

/**
 * Parses a user-entered monetary amount (e.g. "42,50", "42.5", "1 234,56")
 * into positive integer minor units (cents), or returns null if invalid.
 */
export function parseAmountToMinor(raw: string): number | null {
  const cleaned = raw.trim().replace(/[\s\u00a0\u202f]/g, "");
  if (!cleaned) {
    return null;
  }
  const normalized = cleaned.replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const [wholePart, fracPart = ""] = normalized.split(".");
  const whole = Number(wholePart);
  const cents = Number(fracPart.padEnd(2, "0"));
  const minor = whole * 100 + cents;
  if (
    !Number.isSafeInteger(minor) ||
    minor <= 0 ||
    minor > MAX_EXPENSE_AMOUNT_MINOR
  ) {
    return null;
  }
  return minor;
}

/**
 * Formats an integer minor-unit amount in the given currency and locale.
 */
export function formatMinorAmount(
  amountMinor: number,
  currency: CurrencyCode,
  locale = "fr-FR",
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

/**
 * Formats an integer minor-unit amount as an editable decimal string
 * (e.g. 4250 -> "42,50" in French or "42.50" in English).
 */
export function formatEditableAmount(
  amountMinor: number,
  locale = "fr-FR",
): string {
  const separator = locale.startsWith("fr") ? "," : ".";
  const abs = Math.abs(amountMinor);
  const whole = Math.floor(abs / 100);
  const cents = String(abs % 100).padStart(2, "0");
  return `${whole}${separator}${cents}`;
}

/** Returns the short currency symbol for input adornments (e.g. "€", "$ CA"). */
export function currencySymbol(
  currency: CurrencyCode,
  locale = "fr-FR",
): string {
  const parts = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).formatToParts(0);
  return parts.find((p) => p.type === "currency")?.value ?? currency;
}
