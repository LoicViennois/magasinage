/**
 * How an expense is shared between members, computed by the backend and by
 * the app, which does it itself while it has no network (OFF-001).
 */
import type { Doc, Id } from "../_generated/dataModel";
import { appError } from "./errors";
import {
  DEFAULT_CURRENCY,
  equalPercentages,
  splitAmountMinor,
} from "./expenseMath";
import type { CurrencyCode, ExpenseSplitMode, SplitMode } from "./expenseMath";

type Settings = Pick<
  Doc<"expenseSettings">,
  "currency" | "splitMode" | "defaultShares"
>;

/**
 * Resolves the effective default percentage shares for current group members,
 * normalizing gracefully if members joined or left since settings were saved.
 */
export function resolveDefaultShares(
  memberIds: ReadonlyArray<Id<"users">>,
  settings: Settings | null,
): {
  currency: CurrencyCode;
  splitMode: SplitMode;
  defaultShares: Array<{ userId: Id<"users">; percentage: number }>;
} {
  const currency: CurrencyCode = settings?.currency ?? DEFAULT_CURRENCY;
  const splitMode: SplitMode = settings?.splitMode ?? "equal";
  const equal = equalPercentages(memberIds.length);

  if (
    splitMode === "equal" ||
    !settings ||
    settings.defaultShares.length === 0
  ) {
    return {
      currency,
      splitMode: "equal",
      defaultShares: memberIds.map((userId, i) => ({
        userId,
        percentage: equal[i] ?? 0,
      })),
    };
  }

  const savedByUser = new Map(
    settings.defaultShares.map((s) => [s.userId, s.percentage]),
  );
  const existingMembers = memberIds.filter((id) => savedByUser.has(id));
  const newMembersCount = memberIds.length - existingMembers.length;
  const existingTotal = existingMembers.reduce(
    (sum, id) => sum + (savedByUser.get(id) ?? 0),
    0,
  );
  if (existingTotal <= 0) {
    return {
      currency,
      splitMode: "equal",
      defaultShares: memberIds.map((userId, i) => ({
        userId,
        percentage: equal[i] ?? 0,
      })),
    };
  }

  // New members receive 1/N each while existing members keep their relative
  // ratios over the remaining (N - K)/N (using exact integer-scaled weights).
  const rawWeights =
    newMembersCount > 0
      ? memberIds.map((id) =>
          savedByUser.has(id)
            ? (savedByUser.get(id) ?? 0) * existingMembers.length
            : existingTotal,
        )
      : memberIds.map((id) => savedByUser.get(id) ?? 0);

  const basisPoints = splitAmountMinor(10_000, rawWeights);
  return {
    currency,
    splitMode: "percentage",
    defaultShares: memberIds.map((userId, i) => ({
      userId,
      percentage: basisPoints[i] / 100,
    })),
  };
}

/**
 * Validates and builds concrete cent splits for an expense from caller args
 * or from the group's default settings.
 */
export function buildExpenseSplits(
  amountMinor: number,
  memberIds: ReadonlyArray<Id<"users">>,
  settings: Settings | null,
  requestedMode: ExpenseSplitMode | undefined,
  requestedSplits:
    ReadonlyArray<{ userId: Id<"users">; percentage: number }> | undefined,
  requestedSplitAmounts?: ReadonlyArray<{
    userId: Id<"users">;
    amountMinor: number;
  }>,
): {
  splitMode: ExpenseSplitMode;
  splits: Array<{
    userId: Id<"users">;
    amountMinor: number;
    percentage: number;
  }>;
} {
  const memberSet = new Set(memberIds);
  if (memberIds.length === 0) {
    throw appError("NO_MEMBERS", "The group has no members.");
  }

  // If no explicit split was passed, apply the group's default split.
  if (
    requestedMode === undefined &&
    requestedSplits === undefined &&
    requestedSplitAmounts === undefined
  ) {
    const resolved = resolveDefaultShares(memberIds, settings);
    const weights = resolved.defaultShares.map((s) => s.percentage);
    const parts = splitAmountMinor(amountMinor, weights);
    return {
      splitMode: resolved.splitMode,
      splits: resolved.defaultShares.map((s, i) => ({
        userId: s.userId,
        amountMinor: parts[i],
        percentage: s.percentage,
      })),
    };
  }

  const mode: ExpenseSplitMode =
    requestedMode ?? (requestedSplitAmounts ? "amount" : "equal");

  if (mode === "equal") {
    const participantIds =
      requestedSplits && requestedSplits.length > 0
        ? requestedSplits.filter((s) => s.percentage > 0).map((s) => s.userId)
        : [...memberIds];

    const seen = new Set<Id<"users">>();
    const uniqueParticipants: Array<Id<"users">> = [];
    for (const userId of participantIds) {
      if (!memberSet.has(userId)) {
        throw appError(
          "PARTICIPANT_NOT_MEMBER",
          "Split participant is not a member.",
        );
      }
      if (!seen.has(userId)) {
        seen.add(userId);
        uniqueParticipants.push(userId);
      }
    }
    if (uniqueParticipants.length === 0) {
      throw appError(
        "NO_PARTICIPANT",
        "At least one member must participate in the expense.",
      );
    }

    const percentages = equalPercentages(uniqueParticipants.length);
    const parts = splitAmountMinor(
      amountMinor,
      Array<number>(uniqueParticipants.length).fill(1),
    );
    return {
      splitMode: "equal",
      splits: uniqueParticipants.map((userId, i) => ({
        userId,
        amountMinor: parts[i],
        percentage: percentages[i],
      })),
    };
  }

  if (mode === "amount") {
    if (!requestedSplitAmounts || requestedSplitAmounts.length === 0) {
      throw appError("SHARES_MISSING", "Amount split requires member amounts.");
    }
    const seen = new Set<Id<"users">>();
    let totalSplitMinor = 0;
    const validated: Array<{ userId: Id<"users">; amountMinor: number }> = [];
    for (const share of requestedSplitAmounts) {
      if (!memberSet.has(share.userId)) {
        throw appError(
          "PARTICIPANT_NOT_MEMBER",
          "Split participant is not a member.",
        );
      }
      if (seen.has(share.userId)) {
        throw appError("DUPLICATE_PARTICIPANT", "Duplicate member in split.");
      }
      if (
        !Number.isInteger(share.amountMinor) ||
        share.amountMinor < 0 ||
        share.amountMinor > amountMinor
      ) {
        throw appError(
          "SHARE_AMOUNT_INVALID",
          "Share amounts must be non-negative whole cents.",
        );
      }
      seen.add(share.userId);
      totalSplitMinor += share.amountMinor;
      validated.push({ userId: share.userId, amountMinor: share.amountMinor });
    }
    if (totalSplitMinor !== amountMinor) {
      throw appError(
        "SHARE_AMOUNTS_SUM",
        "Share amounts must add up to the expense amount.",
      );
    }

    const basisPoints = splitAmountMinor(
      10_000,
      validated.map((s) => s.amountMinor),
    );
    return {
      splitMode: "amount",
      splits: validated.map((s, i) => ({
        userId: s.userId,
        amountMinor: s.amountMinor,
        percentage: basisPoints[i] / 100,
      })),
    };
  }

  // Custom percentage split.
  if (!requestedSplits || requestedSplits.length === 0) {
    throw appError(
      "SHARES_MISSING",
      "Percentage split requires member shares.",
    );
  }
  const seen = new Set<Id<"users">>();
  let totalBasisPoints = 0;
  const validated: Array<{ userId: Id<"users">; percentage: number }> = [];
  for (const share of requestedSplits) {
    if (!memberSet.has(share.userId)) {
      throw appError(
        "PARTICIPANT_NOT_MEMBER",
        "Split participant is not a member.",
      );
    }
    if (seen.has(share.userId)) {
      throw appError("DUPLICATE_PARTICIPANT", "Duplicate member in split.");
    }
    if (
      !Number.isFinite(share.percentage) ||
      share.percentage < 0 ||
      share.percentage > 100
    ) {
      throw appError(
        "SHARE_PERCENTAGE_INVALID",
        "Share percentages must be between 0 and 100.",
      );
    }
    seen.add(share.userId);
    const bp = Math.round(share.percentage * 100);
    totalBasisPoints += bp;
    validated.push({ userId: share.userId, percentage: bp / 100 });
  }
  if (totalBasisPoints !== 10_000) {
    throw appError(
      "SHARE_PERCENTAGES_SUM",
      "Share percentages must add up to 100%.",
    );
  }

  const parts = splitAmountMinor(
    amountMinor,
    validated.map((s) => s.percentage),
  );
  return {
    splitMode: "percentage",
    splits: validated.map((s, i) => ({
      userId: s.userId,
      amountMinor: parts[i],
      percentage: s.percentage,
    })),
  };
}
