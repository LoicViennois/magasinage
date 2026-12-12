import { describe, expect, inject, test } from "vitest";
import {
  computeBalances,
  computeOptimalSettlements,
  formatMinorAmount,
  parseAmountToMinor,
  splitAmountMinor,
} from "#convex/lib/expenseMath";

const splitRows = inject("specTables")["EXP-003"] ?? [];
const settlementRows = inject("specTables")["EXP-006"] ?? [];

describe("expense math", () => {
  test.for(splitRows)(
    "splits $Montant (centimes) by weights $Poids into $Parts attendues (centimes) @EXP-003",
    (row) => {
      const amount = Number(row["Montant (centimes)"]);
      const weights = row["Poids"].split(",").map(Number);
      const expected = row["Parts attendues (centimes)"].split(",").map(Number);

      const actual = splitAmountMinor(amount, weights);
      expect(actual).toEqual(expected);
      expect(actual.reduce((sum, n) => sum + n, 0)).toBe(amount);
    },
  );

  test.for(settlementRows)(
    "computes optimal settlements for $Soldes (centimes) @EXP-006",
    (row) => {
      const balances = row["Soldes (centimes)"].split(",").map((entry) => {
        const [userId, raw] = entry.split(":");
        return { userId: userId.trim(), balanceMinor: Number(raw) };
      });
      const expectedRaw = row["Virements attendus"].trim();
      const expected = expectedRaw
        ? expectedRaw.split(",").map((transfer) => {
            const [pair, rawAmount] = transfer.split(":");
            const [fromUserId, toUserId] = pair.split("->");
            return {
              fromUserId: fromUserId.trim(),
              toUserId: toUserId.trim(),
              amountMinor: Number(rawAmount),
            };
          })
        : [];

      const actual = computeOptimalSettlements(balances);
      expect(actual).toEqual(expected);
    },
  );

  test("invariants hold across randomized expenses and settlements @EXP-003 @EXP-006", () => {
    // Deterministic PRNG (LCG) so tests never flake.
    let seed = 42;
    const nextInt = (max: number) => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed % max;
    };

    const members = ["u1", "u2", "u3", "u4", "u5"];
    for (let trial = 0; trial < 100; trial++) {
      const memberCount = 2 + nextInt(4);
      const activeMembers = members.slice(0, memberCount);
      const expenseCount = 1 + nextInt(10);
      const entries = [];

      for (let e = 0; e < expenseCount; e++) {
        const amountMinor = 1 + nextInt(50_000);
        const paidBy = activeMembers[nextInt(memberCount)];
        const weights = activeMembers.map(() => 1 + nextInt(100));
        const parts = splitAmountMinor(amountMinor, weights);
        // Invariant: exact cent sum.
        expect(parts.reduce((s, n) => s + n, 0)).toBe(amountMinor);
        entries.push({
          paidBy,
          amountMinor,
          splits: activeMembers.map((userId, i) => ({
            userId,
            amountMinor: parts[i],
          })),
        });
      }

      const balanceMap = computeBalances(activeMembers, entries);
      const balanceList = activeMembers.map((userId) => ({
        userId,
        balanceMinor: balanceMap[userId],
      }));

      // Invariant: sum of all net balances is 0.
      const totalBalance = balanceList.reduce(
        (sum, b) => sum + b.balanceMinor,
        0,
      );
      expect(totalBalance).toBe(0);

      const nonZeroCount = balanceList.filter(
        (b) => b.balanceMinor !== 0,
      ).length;
      const transfers = computeOptimalSettlements(balanceList);

      // Invariant: at most N - 1 transfers for N non-zero balances.
      if (nonZeroCount > 0) {
        expect(transfers.length).toBeLessThanOrEqual(nonZeroCount - 1);
      } else {
        expect(transfers).toHaveLength(0);
      }

      // Invariant: applying all settlements zeroes every member's balance.
      const after = { ...balanceMap };
      for (const transfer of transfers) {
        expect(transfer.amountMinor).toBeGreaterThan(0);
        expect(transfer.fromUserId).not.toBe(transfer.toUserId);
        after[transfer.fromUserId] += transfer.amountMinor;
        after[transfer.toUserId] -= transfer.amountMinor;
      }
      for (const userId of activeMembers) {
        expect(after[userId]).toBe(0);
      }
    }
  });

  test("parses and formats monetary amounts across currencies @EXP-002", () => {
    expect(parseAmountToMinor("40")).toBe(4000);
    expect(parseAmountToMinor("42,50")).toBe(4250);
    expect(parseAmountToMinor("42.5")).toBe(4250);
    expect(parseAmountToMinor("1 234,56")).toBe(123456);
    expect(parseAmountToMinor("0")).toBeNull();
    expect(parseAmountToMinor("-10")).toBeNull();
    expect(parseAmountToMinor("10.123")).toBeNull();
    expect(parseAmountToMinor("abc")).toBeNull();

    expect(formatMinorAmount(4250, "EUR", "fr-FR")).toContain("42,50");
    expect(formatMinorAmount(4250, "EUR", "fr-FR")).toContain("€");
    expect(formatMinorAmount(4250, "CAD", "fr-FR")).toContain("$");
  });
});
