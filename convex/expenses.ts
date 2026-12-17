import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { MAX_MEMBERS_PER_GROUP, requireMember } from "./lib/access";
import { appError } from "./lib/errors";
import {
  COMMON_EXPENSE_LABELS,
  DEFAULT_CURRENCY,
  MAX_EXPENSE_AMOUNT_MINOR,
  computeBalances,
  computeOptimalSettlements,
  equalPercentages,
  splitAmountMinor,
} from "./lib/expenseMath";
import type {
  CurrencyCode,
  ExpenseSplitMode,
  SplitMode,
} from "./lib/expenseMath";
import {
  currencyValidator,
  expenseKindValidator,
  expenseSplitModeValidator,
  shareAmountValidator,
  sharePercentageValidator,
  splitModeValidator,
} from "./lib/expenseValidators";
import { authedMutation, authedQuery } from "./lib/functions";
import { normalizeItemName } from "./lib/itemText";
import { resolveExpenseEmoji } from "./lib/placeEmoji";
import { enforceRateLimit } from "./lib/rateLimit";
import { cleanEmoji, cleanText } from "./lib/validation";

const MAX_LABEL_STATS = 500;
const MAX_STORES_SCAN = 50;
const MAX_BALANCES_PER_GROUP = 500;
const LEGACY_BACKFILL_LIMIT = 1000;
const DEFAULT_SUGGESTIONS_LIMIT = 12;
const MAX_SUGGESTIONS_LIMIT = 30;

const expenseSettingsResultValidator = v.object({
  currency: currencyValidator,
  splitMode: splitModeValidator,
  defaultShares: v.array(sharePercentageValidator),
});

const balanceItemValidator = v.object({
  userId: v.id("users"),
  name: v.string(),
  image: v.optional(v.string()),
  isCurrentMember: v.boolean(),
  balanceMinor: v.number(),
});

const settlementSuggestionValidator = v.object({
  fromUserId: v.id("users"),
  fromName: v.string(),
  toUserId: v.id("users"),
  toName: v.string(),
  amountMinor: v.number(),
});

const hydratedSplitValidator = v.object({
  userId: v.id("users"),
  name: v.string(),
  amountMinor: v.number(),
  percentage: v.number(),
});

const expenseEntryValidator = v.object({
  _id: v.id("expenses"),
  _creationTime: v.number(),
  kind: expenseKindValidator,
  label: v.string(),
  // Absent on a reimbursement.
  emoji: v.optional(v.string()),
  amountMinor: v.number(),
  paidBy: v.id("users"),
  paidByName: v.string(),
  paidAt: v.number(),
  splitMode: expenseSplitModeValidator,
  splits: v.array(hydratedSplitValidator),
});

const overviewResultValidator = v.object({
  currency: currencyValidator,
  splitMode: splitModeValidator,
  defaultShares: v.array(sharePercentageValidator),
  totalExpensesMinor: v.number(),
  entryCount: v.number(),
  balances: v.array(balanceItemValidator),
  settlements: v.array(settlementSuggestionValidator),
});

const labelSuggestionValidator = v.object({
  label: v.string(),
  emoji: v.string(),
  reason: v.union(
    v.literal("frequent"),
    v.literal("store"),
    v.literal("common"),
  ),
});

/** The group's stores (bounded), to take an expense's emoji from its label. */
async function loadGroupStores(ctx: QueryCtx, groupId: Id<"groups">) {
  return await ctx.db
    .query("stores")
    .withIndex("by_groupId_and_order", (q) => q.eq("groupId", groupId))
    .take(MAX_STORES_SCAN);
}

async function loadGroupMembers(ctx: QueryCtx, groupId: Id<"groups">) {
  const memberships = await ctx.db
    .query("memberships")
    .withIndex("by_groupId_and_userId", (q) => q.eq("groupId", groupId))
    .take(MAX_MEMBERS_PER_GROUP);
  const users = await Promise.all(
    memberships.map(async (m) => {
      const user = await ctx.db.get("users", m.userId);
      return user ? { user, membership: m } : null;
    }),
  );
  return users
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => a.membership._creationTime - b.membership._creationTime);
}

/**
 * Resolves the effective default percentage shares for current group members,
 * normalizing gracefully if members joined or left since settings were saved.
 */
function resolveDefaultShares(
  memberIds: ReadonlyArray<Id<"users">>,
  settings: Doc<"expenseSettings"> | null,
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
function buildExpenseSplits(
  amountMinor: number,
  memberIds: ReadonlyArray<Id<"users">>,
  settings: Doc<"expenseSettings"> | null,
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
    throw appError("CONFLICT", "The group has no members.");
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
          "INVALID_ARGUMENT",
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
        "INVALID_ARGUMENT",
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
      throw appError(
        "INVALID_ARGUMENT",
        "Amount split requires member amounts.",
      );
    }
    const seen = new Set<Id<"users">>();
    let totalSplitMinor = 0;
    const validated: Array<{ userId: Id<"users">; amountMinor: number }> = [];
    for (const share of requestedSplitAmounts) {
      if (!memberSet.has(share.userId)) {
        throw appError(
          "INVALID_ARGUMENT",
          "Split participant is not a member.",
        );
      }
      if (seen.has(share.userId)) {
        throw appError("INVALID_ARGUMENT", "Duplicate member in split.");
      }
      if (
        !Number.isInteger(share.amountMinor) ||
        share.amountMinor < 0 ||
        share.amountMinor > amountMinor
      ) {
        throw appError(
          "INVALID_ARGUMENT",
          "Share amounts must be non-negative whole cents.",
        );
      }
      seen.add(share.userId);
      totalSplitMinor += share.amountMinor;
      validated.push({ userId: share.userId, amountMinor: share.amountMinor });
    }
    if (totalSplitMinor !== amountMinor) {
      throw appError(
        "INVALID_ARGUMENT",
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
      "INVALID_ARGUMENT",
      "Percentage split requires member shares.",
    );
  }
  const seen = new Set<Id<"users">>();
  let totalBasisPoints = 0;
  const validated: Array<{ userId: Id<"users">; percentage: number }> = [];
  for (const share of requestedSplits) {
    if (!memberSet.has(share.userId)) {
      throw appError("INVALID_ARGUMENT", "Split participant is not a member.");
    }
    if (seen.has(share.userId)) {
      throw appError("INVALID_ARGUMENT", "Duplicate member in split.");
    }
    if (
      !Number.isFinite(share.percentage) ||
      share.percentage < 0 ||
      share.percentage > 100
    ) {
      throw appError(
        "INVALID_ARGUMENT",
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
      "INVALID_ARGUMENT",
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

function validateAmountMinor(amountMinor: number) {
  if (
    !Number.isInteger(amountMinor) ||
    amountMinor <= 0 ||
    amountMinor > MAX_EXPENSE_AMOUNT_MINOR
  ) {
    throw appError(
      "INVALID_ARGUMENT",
      "Amount must be a positive integer within the allowed range.",
    );
  }
}

const MIN_PAID_AT = Date.UTC(2000, 0, 1);
// Tolerates the gap between a member's local "today" and the server clock.
const PAID_AT_FUTURE_TOLERANCE_MS = 24 * 60 * 60 * 1000;

function validatePaidAt(paidAt: number) {
  if (
    !Number.isInteger(paidAt) ||
    paidAt < MIN_PAID_AT ||
    paidAt > Date.now() + PAID_AT_FUTURE_TOLERANCE_MS
  ) {
    throw appError(
      "INVALID_ARGUMENT",
      "Expense date must be between the year 2000 and today.",
    );
  }
}

async function recordLabelUsage(
  ctx: MutationCtx,
  groupId: Id<"groups">,
  label: string,
) {
  const normalizedLabel = normalizeItemName(label);
  if (!normalizedLabel) {
    return;
  }
  const now = Date.now();
  const existing = await ctx.db
    .query("expenseLabelStats")
    .withIndex("by_groupId_and_normalizedLabel", (q) =>
      q.eq("groupId", groupId).eq("normalizedLabel", normalizedLabel),
    )
    .unique();
  if (existing) {
    await ctx.db.patch("expenseLabelStats", existing._id, {
      label,
      count: existing.count + 1,
      lastUsedAt: now,
    });
    return;
  }
  const all = await ctx.db
    .query("expenseLabelStats")
    .withIndex("by_groupId_and_normalizedLabel", (q) =>
      q.eq("groupId", groupId),
    )
    .take(MAX_LABEL_STATS);
  if (all.length < MAX_LABEL_STATS) {
    await ctx.db.insert("expenseLabelStats", {
      groupId,
      normalizedLabel,
      label,
      count: 1,
      lastUsedAt: now,
    });
  }
}

function queryMatchRank(label: string, normalizedQuery: string): number | null {
  if (!normalizedQuery) {
    return 0;
  }
  const normalized = normalizeItemName(label);
  if (normalized.startsWith(normalizedQuery)) {
    return 0;
  }
  if (normalized.split(" ").some((word) => word.startsWith(normalizedQuery))) {
    return 1;
  }
  if (normalized.includes(normalizedQuery)) {
    return 2;
  }
  return null;
}

export const settings = authedQuery({
  args: { groupId: v.id("groups") },
  returns: expenseSettingsResultValidator,
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    const [members, doc] = await Promise.all([
      loadGroupMembers(ctx, args.groupId),
      ctx.db
        .query("expenseSettings")
        .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
        .unique(),
    ]);
    return resolveDefaultShares(
      members.map((m) => m.user._id),
      doc,
    );
  },
});

export const updateSettings = authedMutation({
  args: {
    groupId: v.id("groups"),
    currency: currencyValidator,
    splitMode: splitModeValidator,
    defaultShares: v.optional(v.array(sharePercentageValidator)),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);

    const members = await loadGroupMembers(ctx, args.groupId);
    const memberSet = new Set(members.map((m) => m.user._id));

    const normalizedShares: Array<{ userId: Id<"users">; percentage: number }> =
      [];

    if (args.splitMode === "percentage") {
      const shares = args.defaultShares ?? [];
      if (shares.length === 0) {
        throw appError(
          "INVALID_ARGUMENT",
          "Custom default split requires member shares.",
        );
      }
      const seen = new Set<Id<"users">>();
      let totalBp = 0;
      for (const share of shares) {
        if (!memberSet.has(share.userId)) {
          throw appError(
            "INVALID_ARGUMENT",
            "Split participant is not a member.",
          );
        }
        if (seen.has(share.userId)) {
          throw appError("INVALID_ARGUMENT", "Duplicate member in split.");
        }
        if (
          !Number.isFinite(share.percentage) ||
          share.percentage < 0 ||
          share.percentage > 100
        ) {
          throw appError(
            "INVALID_ARGUMENT",
            "Share percentages must be between 0 and 100.",
          );
        }
        seen.add(share.userId);
        const bp = Math.round(share.percentage * 100);
        totalBp += bp;
        normalizedShares.push({ userId: share.userId, percentage: bp / 100 });
      }
      if (totalBp !== 10_000) {
        throw appError(
          "INVALID_ARGUMENT",
          "Share percentages must add up to 100%.",
        );
      }
    }

    const existing = await ctx.db
      .query("expenseSettings")
      .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
      .unique();
    if (existing) {
      await ctx.db.patch("expenseSettings", existing._id, {
        currency: args.currency,
        splitMode: args.splitMode,
        defaultShares: normalizedShares,
      });
    } else {
      await ctx.db.insert("expenseSettings", {
        groupId: args.groupId,
        currency: args.currency,
        splitMode: args.splitMode,
        defaultShares: normalizedShares,
      });
    }
    return null;
  },
});

type ExpenseDeltaEntry = {
  kind: "expense" | "settlement";
  amountMinor: number;
  paidBy: Id<"users">;
  splits: ReadonlyArray<{ userId: Id<"users">; amountMinor: number }>;
};

async function ensureTotalsInitialized(
  ctx: MutationCtx,
  groupId: Id<"groups">,
): Promise<Doc<"expenseTotals">> {
  const existingTotals = await ctx.db
    .query("expenseTotals")
    .withIndex("by_groupId", (q) => q.eq("groupId", groupId))
    .unique();
  if (existingTotals) {
    return existingTotals;
  }

  // Lazily backfill from any legacy expenses written before incremental totals existed.
  const legacyEntries = await ctx.db
    .query("expenses")
    .withIndex("by_groupId_and_paidAt", (q) => q.eq("groupId", groupId))
    .take(LEGACY_BACKFILL_LIMIT);
  const totalExpensesMinor = legacyEntries.reduce(
    (sum, entry) => (entry.kind === "expense" ? sum + entry.amountMinor : sum),
    0,
  );
  const balanceMap = computeBalances([], legacyEntries);

  const totalsId = await ctx.db.insert("expenseTotals", {
    groupId,
    totalExpensesMinor,
    entryCount: legacyEntries.length,
  });
  for (const [userId, balanceMinor] of Object.entries(balanceMap)) {
    await ctx.db.insert("expenseBalances", {
      groupId,
      userId: userId as Id<"users">,
      balanceMinor,
    });
  }
  return (await ctx.db.get("expenseTotals", totalsId))!;
}

async function applyExpenseDelta(
  ctx: MutationCtx,
  totals: Doc<"expenseTotals">,
  removed: ExpenseDeltaEntry | null,
  added: ExpenseDeltaEntry | null,
) {
  let expenseTotalDelta = 0;
  let entryCountDelta = 0;
  const userDeltas = new Map<Id<"users">, number>();

  const accumulate = (entry: ExpenseDeltaEntry, sign: 1 | -1) => {
    if (entry.kind === "expense") {
      expenseTotalDelta += sign * entry.amountMinor;
    }
    entryCountDelta += sign;
    userDeltas.set(
      entry.paidBy,
      (userDeltas.get(entry.paidBy) ?? 0) + sign * entry.amountMinor,
    );
    for (const split of entry.splits) {
      userDeltas.set(
        split.userId,
        (userDeltas.get(split.userId) ?? 0) - sign * split.amountMinor,
      );
    }
  };

  if (removed) accumulate(removed, -1);
  if (added) accumulate(added, 1);

  await ctx.db.patch("expenseTotals", totals._id, {
    totalExpensesMinor: totals.totalExpensesMinor + expenseTotalDelta,
    entryCount: Math.max(0, totals.entryCount + entryCountDelta),
  });

  for (const [userId, delta] of userDeltas) {
    const existing = await ctx.db
      .query("expenseBalances")
      .withIndex("by_groupId_and_userId", (q) =>
        q.eq("groupId", totals.groupId).eq("userId", userId),
      )
      .unique();
    if (existing) {
      if (delta !== 0) {
        await ctx.db.patch("expenseBalances", existing._id, {
          balanceMinor: existing.balanceMinor + delta,
        });
      }
    } else {
      await ctx.db.insert("expenseBalances", {
        groupId: totals.groupId,
        userId,
        balanceMinor: delta,
      });
    }
  }
}

export const overview = authedQuery({
  args: { groupId: v.id("groups") },
  returns: overviewResultValidator,
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);

    const [members, settingsDoc, totalsDoc, balanceDocs] = await Promise.all([
      loadGroupMembers(ctx, args.groupId),
      ctx.db
        .query("expenseSettings")
        .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
        .unique(),
      ctx.db
        .query("expenseTotals")
        .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
        .unique(),
      ctx.db
        .query("expenseBalances")
        .withIndex("by_groupId_and_userId", (q) =>
          q.eq("groupId", args.groupId),
        )
        .take(MAX_BALANCES_PER_GROUP),
    ]);

    const memberIds = members.map((m) => m.user._id);
    const currentMemberSet = new Set<Id<"users">>(memberIds);
    const resolvedSettings = resolveDefaultShares(memberIds, settingsDoc);

    let totalExpensesMinor = 0;
    let entryCount = 0;
    const balanceMap: Record<string, number> = {};
    for (const id of memberIds) {
      balanceMap[id] = 0;
    }

    if (totalsDoc) {
      totalExpensesMinor = totalsDoc.totalExpensesMinor;
      entryCount = totalsDoc.entryCount;
      for (const doc of balanceDocs) {
        balanceMap[doc.userId] = doc.balanceMinor;
      }
    } else {
      // Fallback for pre-existing preview groups before first write initializes totals.
      const legacyCheck = await ctx.db
        .query("expenses")
        .withIndex("by_groupId_and_paidAt", (q) =>
          q.eq("groupId", args.groupId),
        )
        .take(1);
      if (legacyCheck.length > 0) {
        const legacyEntries = await ctx.db
          .query("expenses")
          .withIndex("by_groupId_and_paidAt", (q) =>
            q.eq("groupId", args.groupId),
          )
          .take(LEGACY_BACKFILL_LIMIT);
        totalExpensesMinor = legacyEntries.reduce(
          (sum, entry) =>
            entry.kind === "expense" ? sum + entry.amountMinor : sum,
          0,
        );
        entryCount = legacyEntries.length;
        Object.assign(balanceMap, computeBalances(memberIds, legacyEntries));
      }
    }

    const participantIds = Object.keys(balanceMap) as Array<Id<"users">>;
    // Include all current members, plus any former member with a non-zero balance.
    const visibleBalanceIds = participantIds.filter(
      (id) => currentMemberSet.has(id) || balanceMap[id] !== 0,
    );

    const usersById = new Map<Id<"users">, { name: string; image?: string }>();
    for (const m of members) {
      usersById.set(m.user._id, { name: m.user.name, image: m.user.image });
    }
    const missingIds = visibleBalanceIds.filter((id) => !usersById.has(id));
    if (missingIds.length > 0) {
      await Promise.all(
        missingIds.map(async (userId) => {
          const user = await ctx.db.get("users", userId);
          usersById.set(userId, {
            name: user?.name ?? "",
            image: user?.image,
          });
        }),
      );
    }
    const nameOf = (userId: Id<"users">) => usersById.get(userId)?.name ?? "";

    const balances = visibleBalanceIds.map((userId) => {
      const profile = usersById.get(userId);
      return {
        userId,
        name: profile?.name ?? "",
        ...(profile?.image !== undefined ? { image: profile.image } : {}),
        isCurrentMember: currentMemberSet.has(userId),
        balanceMinor: balanceMap[userId],
      };
    });

    const settlements = computeOptimalSettlements(
      balances.map((b) => ({ userId: b.userId, balanceMinor: b.balanceMinor })),
    ).map((t) => ({
      fromUserId: t.fromUserId as Id<"users">,
      fromName: nameOf(t.fromUserId as Id<"users">),
      toUserId: t.toUserId as Id<"users">,
      toName: nameOf(t.toUserId as Id<"users">),
      amountMinor: t.amountMinor,
    }));

    return {
      ...resolvedSettings,
      totalExpensesMinor,
      entryCount,
      balances,
      settlements,
    };
  },
});

export const list = authedQuery({
  args: {
    groupId: v.id("groups"),
    kind: v.optional(expenseKindValidator),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(expenseEntryValidator),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);

    const kind = args.kind;
    const result =
      kind !== undefined
        ? await ctx.db
            .query("expenses")
            .withIndex("by_groupId_and_kind_and_paidAt", (q) =>
              q.eq("groupId", args.groupId).eq("kind", kind),
            )
            .order("desc")
            .paginate(args.paginationOpts)
        : await ctx.db
            .query("expenses")
            .withIndex("by_groupId_and_paidAt", (q) =>
              q.eq("groupId", args.groupId),
            )
            .order("desc")
            .paginate(args.paginationOpts);

    const userIds = new Set<Id<"users">>();
    for (const entry of result.page) {
      userIds.add(entry.paidBy);
      for (const split of entry.splits) {
        userIds.add(split.userId);
      }
    }
    const usersById = new Map<Id<"users">, string>();
    await Promise.all(
      [...userIds].map(async (userId) => {
        const user = await ctx.db.get("users", userId);
        usersById.set(userId, user?.name ?? "");
      }),
    );
    const nameOf = (userId: Id<"users">) => usersById.get(userId) ?? "";
    const stores = await loadGroupStores(ctx, args.groupId);

    return {
      ...result,
      page: result.page.map((entry) => ({
        _id: entry._id,
        _creationTime: entry._creationTime,
        kind: entry.kind,
        label: entry.label,
        emoji:
          entry.kind === "expense"
            ? (entry.emoji ?? resolveExpenseEmoji(entry.label, stores))
            : undefined,
        amountMinor: entry.amountMinor,
        paidBy: entry.paidBy,
        paidByName: nameOf(entry.paidBy),
        paidAt: entry.paidAt,
        splitMode: entry.splitMode,
        splits: entry.splits.map((s) => ({
          userId: s.userId,
          name: nameOf(s.userId),
          amountMinor: s.amountMinor,
          percentage: s.percentage,
        })),
      })),
    };
  },
});

export const labelSuggestions = authedQuery({
  args: {
    groupId: v.id("groups"),
    query: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  returns: v.array(labelSuggestionValidator),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    const limit = Math.min(
      Math.max(Math.floor(args.limit ?? DEFAULT_SUGGESTIONS_LIMIT), 1),
      MAX_SUGGESTIONS_LIMIT,
    );
    const normalizedQuery = args.query ? normalizeItemName(args.query) : "";

    const [stats, stores] = await Promise.all([
      ctx.db
        .query("expenseLabelStats")
        .withIndex("by_groupId_and_count", (q) => q.eq("groupId", args.groupId))
        .order("desc")
        .take(normalizedQuery ? MAX_LABEL_STATS : 50),
      ctx.db
        .query("stores")
        .withIndex("by_groupId_and_order", (q) => q.eq("groupId", args.groupId))
        .take(MAX_STORES_SCAN),
    ]);

    type Candidate = {
      label: string;
      reason: "frequent" | "store" | "common";
      matchRank: number;
      tier: number;
      score: number;
    };

    const collectCandidates = (query: string): Array<Candidate> => {
      const seen = new Set<string>();
      const candidates: Array<Candidate> = [];
      for (const stat of stats) {
        const rank = queryMatchRank(stat.label, query);
        if (rank === null || seen.has(stat.normalizedLabel)) {
          continue;
        }
        seen.add(stat.normalizedLabel);
        candidates.push({
          label: stat.label,
          reason: "frequent",
          matchRank: rank,
          tier: 0,
          score: stat.count,
        });
      }

      for (const [index, store] of stores.entries()) {
        const key = normalizeItemName(store.name);
        const rank = queryMatchRank(store.name, query);
        if (rank === null || seen.has(key)) {
          continue;
        }
        seen.add(key);
        candidates.push({
          label: store.name,
          reason: "store",
          matchRank: rank,
          tier: 1,
          score: stores.length - index,
        });
      }

      for (const [index, common] of COMMON_EXPENSE_LABELS.entries()) {
        const key = normalizeItemName(common);
        const rank = queryMatchRank(common, query);
        if (rank === null || seen.has(key)) {
          continue;
        }
        seen.add(key);
        candidates.push({
          label: common,
          reason: "common",
          matchRank: rank,
          tier: 2,
          score: COMMON_EXPENSE_LABELS.length - index,
        });
      }

      return candidates.sort(
        (a, b) =>
          a.matchRank - b.matchRank || a.tier - b.tier || b.score - a.score,
      );
    };

    // Never leave the strip empty: when nothing matches the query, fall back
    // to the unfiltered usual labels.
    let candidates = collectCandidates(normalizedQuery);
    if (candidates.length === 0 && normalizedQuery) {
      candidates = collectCandidates("");
    }

    return candidates.slice(0, limit).map(({ label, reason }) => ({
      label,
      emoji: resolveExpenseEmoji(label, stores),
      reason,
    }));
  },
});

export const add = authedMutation({
  args: {
    groupId: v.id("groups"),
    label: v.string(),
    // Without one, the store of that name or the label decides.
    emoji: v.optional(v.string()),
    amountMinor: v.number(),
    paidBy: v.optional(v.id("users")),
    splitMode: v.optional(expenseSplitModeValidator),
    splits: v.optional(v.array(sharePercentageValidator)),
    splitAmounts: v.optional(v.array(shareAmountValidator)),
    paidAt: v.optional(v.number()),
  },
  returns: v.id("expenses"),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    validateAmountMinor(args.amountMinor);
    if (args.paidAt !== undefined) {
      validatePaidAt(args.paidAt);
    }
    const label = cleanText(args.label, "Expense label", { max: 120 });
    const emoji =
      args.emoji === undefined
        ? resolveExpenseEmoji(label, await loadGroupStores(ctx, args.groupId))
        : cleanEmoji(args.emoji);

    const [members, settingsDoc] = await Promise.all([
      loadGroupMembers(ctx, args.groupId),
      ctx.db
        .query("expenseSettings")
        .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
        .unique(),
    ]);

    const memberIds = members.map((m) => m.user._id);
    const paidBy = args.paidBy ?? ctx.user._id;
    if (!memberIds.includes(paidBy)) {
      throw appError("INVALID_ARGUMENT", "Payer must be a group member.");
    }

    const { splitMode, splits } = buildExpenseSplits(
      args.amountMinor,
      memberIds,
      settingsDoc,
      args.splitMode,
      args.splits,
      args.splitAmounts,
    );

    const totals = await ensureTotalsInitialized(ctx, args.groupId);
    const expenseId = await ctx.db.insert("expenses", {
      groupId: args.groupId,
      kind: "expense",
      label,
      emoji,
      amountMinor: args.amountMinor,
      paidBy,
      splitMode,
      splits,
      paidAt: args.paidAt ?? Date.now(),
      createdBy: ctx.user._id,
    });
    await applyExpenseDelta(ctx, totals, null, {
      kind: "expense",
      amountMinor: args.amountMinor,
      paidBy,
      splits,
    });
    await recordLabelUsage(ctx, args.groupId, label);
    return expenseId;
  },
});

export const update = authedMutation({
  args: {
    expenseId: v.id("expenses"),
    label: v.string(),
    // Without one, the expense keeps its emoji, or takes the one of its new
    // label when the label changed.
    emoji: v.optional(v.string()),
    amountMinor: v.number(),
    paidBy: v.id("users"),
    splitMode: expenseSplitModeValidator,
    splits: v.optional(v.array(sharePercentageValidator)),
    splitAmounts: v.optional(v.array(shareAmountValidator)),
    paidAt: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const expense = await ctx.db.get("expenses", args.expenseId);
    if (!expense) {
      throw appError("NOT_FOUND", "Expense not found.");
    }
    await requireMember(ctx, expense.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);

    if (expense.kind !== "expense") {
      throw appError("CONFLICT", "A reimbursement cannot be edited.");
    }

    validateAmountMinor(args.amountMinor);
    if (args.paidAt !== undefined) {
      validatePaidAt(args.paidAt);
    }
    const label = cleanText(args.label, "Expense label", { max: 120 });
    const labelChanged =
      normalizeItemName(label) !== normalizeItemName(expense.label);
    const emoji =
      args.emoji !== undefined
        ? cleanEmoji(args.emoji)
        : labelChanged || expense.emoji === undefined
          ? resolveExpenseEmoji(
              label,
              await loadGroupStores(ctx, expense.groupId),
            )
          : expense.emoji;

    const [members, settingsDoc] = await Promise.all([
      loadGroupMembers(ctx, expense.groupId),
      ctx.db
        .query("expenseSettings")
        .withIndex("by_groupId", (q) => q.eq("groupId", expense.groupId))
        .unique(),
    ]);
    const memberIds = members.map((m) => m.user._id);
    if (!memberIds.includes(args.paidBy)) {
      throw appError("INVALID_ARGUMENT", "Payer must be a group member.");
    }

    const { splitMode, splits } = buildExpenseSplits(
      args.amountMinor,
      memberIds,
      settingsDoc,
      args.splitMode,
      args.splits,
      args.splitAmounts,
    );

    const totals = await ensureTotalsInitialized(ctx, expense.groupId);
    await ctx.db.patch("expenses", expense._id, {
      label,
      emoji,
      amountMinor: args.amountMinor,
      paidBy: args.paidBy,
      splitMode,
      splits,
      paidAt: args.paidAt ?? expense.paidAt,
    });
    await applyExpenseDelta(ctx, totals, expense, {
      kind: "expense",
      amountMinor: args.amountMinor,
      paidBy: args.paidBy,
      splits,
    });
    if (labelChanged) {
      await recordLabelUsage(ctx, expense.groupId, label);
    }
    return null;
  },
});

export const settle = authedMutation({
  args: {
    groupId: v.id("groups"),
    fromUserId: v.id("users"),
    toUserId: v.id("users"),
    amountMinor: v.number(),
  },
  returns: v.id("expenses"),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    validateAmountMinor(args.amountMinor);

    if (args.fromUserId === args.toUserId) {
      throw appError(
        "INVALID_ARGUMENT",
        "Reimbursement must be between two different members.",
      );
    }

    const [members, totals] = await Promise.all([
      loadGroupMembers(ctx, args.groupId),
      ensureTotalsInitialized(ctx, args.groupId),
    ]);
    const balanceDocs = await ctx.db
      .query("expenseBalances")
      .withIndex("by_groupId_and_userId", (q) => q.eq("groupId", args.groupId))
      .take(MAX_BALANCES_PER_GROUP);

    // Allow settling between current members or former members who have expenses in this group.
    const knownUsers = new Set<Id<"users">>(members.map((m) => m.user._id));
    for (const doc of balanceDocs) {
      knownUsers.add(doc.userId);
    }
    if (!knownUsers.has(args.fromUserId) || !knownUsers.has(args.toUserId)) {
      throw appError(
        "INVALID_ARGUMENT",
        "Reimbursement participants must belong to the group.",
      );
    }

    const splits = [
      {
        userId: args.toUserId,
        amountMinor: args.amountMinor,
        percentage: 100,
      },
    ];
    const settlementId = await ctx.db.insert("expenses", {
      groupId: args.groupId,
      kind: "settlement",
      label: "",
      amountMinor: args.amountMinor,
      paidBy: args.fromUserId,
      splitMode: "percentage",
      splits,
      paidAt: Date.now(),
      createdBy: ctx.user._id,
    });
    await applyExpenseDelta(ctx, totals, null, {
      kind: "settlement",
      amountMinor: args.amountMinor,
      paidBy: args.fromUserId,
      splits,
    });
    return settlementId;
  },
});

export const updateSettlement = authedMutation({
  args: {
    expenseId: v.id("expenses"),
    fromUserId: v.id("users"),
    toUserId: v.id("users"),
    amountMinor: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const settlement = await ctx.db.get("expenses", args.expenseId);
    if (!settlement) {
      throw appError("NOT_FOUND", "Reimbursement not found.");
    }
    await requireMember(ctx, settlement.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);

    if (settlement.kind !== "settlement") {
      throw appError("CONFLICT", "Only reimbursements can be edited here.");
    }
    validateAmountMinor(args.amountMinor);
    if (args.fromUserId === args.toUserId) {
      throw appError(
        "INVALID_ARGUMENT",
        "Reimbursement must be between two different members.",
      );
    }

    const [members, totals] = await Promise.all([
      loadGroupMembers(ctx, settlement.groupId),
      ensureTotalsInitialized(ctx, settlement.groupId),
    ]);
    const balanceDocs = await ctx.db
      .query("expenseBalances")
      .withIndex("by_groupId_and_userId", (q) =>
        q.eq("groupId", settlement.groupId),
      )
      .take(MAX_BALANCES_PER_GROUP);
    const knownUsers = new Set<Id<"users">>(members.map((m) => m.user._id));
    for (const doc of balanceDocs) {
      knownUsers.add(doc.userId);
    }
    knownUsers.add(settlement.paidBy);
    for (const s of settlement.splits) {
      knownUsers.add(s.userId);
    }
    if (!knownUsers.has(args.fromUserId) || !knownUsers.has(args.toUserId)) {
      throw appError(
        "INVALID_ARGUMENT",
        "Reimbursement participants must belong to the group.",
      );
    }

    const splits = [
      {
        userId: args.toUserId,
        amountMinor: args.amountMinor,
        percentage: 100,
      },
    ];
    await ctx.db.patch("expenses", settlement._id, {
      paidBy: args.fromUserId,
      amountMinor: args.amountMinor,
      splits,
    });
    await applyExpenseDelta(ctx, totals, settlement, {
      kind: "settlement",
      amountMinor: args.amountMinor,
      paidBy: args.fromUserId,
      splits,
    });
    return null;
  },
});

/** How long a removal can be undone (EXP-011), in ms. */
export const RESTORE_WINDOW_MS = 10 * 60 * 1000;

/**
 * Removes an expense or a reimbursement. It is kept aside for
 * `RESTORE_WINDOW_MS` so that `restore` can put it back (EXP-011); the
 * returned id names it there.
 */
export const remove = authedMutation({
  args: { expenseId: v.id("expenses") },
  returns: v.id("removedExpenses"),
  handler: async (ctx, args) => {
    const expense = await ctx.db.get("expenses", args.expenseId);
    if (!expense) {
      throw appError("NOT_FOUND", "Expense not found.");
    }
    await requireMember(ctx, expense.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const totals = await ensureTotalsInitialized(ctx, expense.groupId);
    const { _id, _creationTime, ...fields } = expense;
    const removedId = await ctx.db.insert("removedExpenses", fields);
    await ctx.db.delete("expenses", _id);
    await applyExpenseDelta(ctx, totals, expense, null);
    await ctx.scheduler.runAfter(
      RESTORE_WINDOW_MS,
      internal.expenses.purgeRemoved,
      { removedId },
    );
    return removedId;
  },
});

/** Puts back a removed expense or reimbursement as it was (EXP-011). */
export const restore = authedMutation({
  args: { removedId: v.id("removedExpenses") },
  returns: v.id("expenses"),
  handler: async (ctx, args) => {
    const removed = await ctx.db.get("removedExpenses", args.removedId);
    if (!removed) {
      throw appError("NOT_FOUND", "Removed expense not found.");
    }
    await requireMember(ctx, removed.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const totals = await ensureTotalsInitialized(ctx, removed.groupId);
    const { _id, _creationTime, ...fields } = removed;
    const expenseId = await ctx.db.insert("expenses", fields);
    await ctx.db.delete("removedExpenses", _id);
    await applyExpenseDelta(ctx, totals, null, removed);
    return expenseId;
  },
});

/** Makes a removal final once it can no longer be undone. */
export const purgeRemoved = internalMutation({
  args: { removedId: v.id("removedExpenses") },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (await ctx.db.get("removedExpenses", args.removedId)) {
      await ctx.db.delete("removedExpenses", args.removedId);
    }
    return null;
  },
});
