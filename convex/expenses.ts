import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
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
import type { CurrencyCode, SplitMode } from "./lib/expenseMath";
import {
  currencyValidator,
  expenseKindValidator,
  sharePercentageValidator,
  splitModeValidator,
} from "./lib/expenseValidators";
import { authedMutation, authedQuery } from "./lib/functions";
import { normalizeItemName } from "./lib/itemText";
import { enforceRateLimit } from "./lib/rateLimit";
import { cleanText } from "./lib/validation";

const MAX_EXPENSES_PER_GROUP = 1000;
const MAX_LABEL_STATS = 500;
const MAX_STORES_SCAN = 50;
const DEFAULT_SUGGESTIONS_LIMIT = 12;
const MAX_SUGGESTIONS_LIMIT = 30;

const expenseSettingsResultValidator = v.object({
  currency: currencyValidator,
  splitMode: splitModeValidator,
  defaultShares: v.array(sharePercentageValidator),
  lastCheckedStoreName: v.union(v.string(), v.null()),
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
  amountMinor: v.number(),
  paidBy: v.id("users"),
  paidByName: v.string(),
  paidAt: v.number(),
  splitMode: splitModeValidator,
  splits: v.array(hydratedSplitValidator),
});

const overviewResultValidator = v.object({
  currency: currencyValidator,
  splitMode: splitModeValidator,
  defaultShares: v.array(sharePercentageValidator),
  lastCheckedStoreName: v.union(v.string(), v.null()),
  totalExpensesMinor: v.number(),
  balances: v.array(balanceItemValidator),
  settlements: v.array(settlementSuggestionValidator),
  entries: v.array(expenseEntryValidator),
});

const labelSuggestionValidator = v.object({
  label: v.string(),
  reason: v.union(
    v.literal("frequent"),
    v.literal("store"),
    v.literal("common"),
  ),
});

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
  const rawWeights = memberIds.map((id) => savedByUser.get(id) ?? 0);
  const total = rawWeights.reduce((sum, w) => sum + w, 0);
  if (total <= 0) {
    return {
      currency,
      splitMode: "equal",
      defaultShares: memberIds.map((userId, i) => ({
        userId,
        percentage: equal[i] ?? 0,
      })),
    };
  }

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

async function resolveLastCheckedStoreName(
  ctx: QueryCtx,
  groupId: Id<"groups">,
  settings: Doc<"expenseSettings"> | null,
): Promise<string | null> {
  if (!settings?.lastCheckedStoreId) {
    return null;
  }
  const store = await ctx.db.get("stores", settings.lastCheckedStoreId);
  if (!store || store.groupId !== groupId) {
    return null;
  }
  return store.name;
}

/**
 * Validates and builds concrete cent splits for an expense from caller args
 * or from the group's default settings.
 */
function buildExpenseSplits(
  amountMinor: number,
  memberIds: ReadonlyArray<Id<"users">>,
  settings: Doc<"expenseSettings"> | null,
  requestedMode: SplitMode | undefined,
  requestedSplits:
    ReadonlyArray<{ userId: Id<"users">; percentage: number }> | undefined,
): {
  splitMode: SplitMode;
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
  if (requestedMode === undefined && requestedSplits === undefined) {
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

  const mode: SplitMode = requestedMode ?? "equal";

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

/**
 * Updates the group's last checked store (called when a shopping list item is
 * marked completed).
 */
export async function recordLastCheckedStore(
  ctx: MutationCtx,
  groupId: Id<"groups">,
  storeId: Id<"stores"> | undefined,
) {
  const existing = await ctx.db
    .query("expenseSettings")
    .withIndex("by_groupId", (q) => q.eq("groupId", groupId))
    .unique();
  if (existing) {
    await ctx.db.patch("expenseSettings", existing._id, {
      lastCheckedStoreId: storeId,
    });
  } else if (storeId !== undefined) {
    await ctx.db.insert("expenseSettings", {
      groupId,
      currency: DEFAULT_CURRENCY,
      splitMode: "equal",
      defaultShares: [],
      lastCheckedStoreId: storeId,
    });
  }
}

/** Clears lastCheckedStoreId when that store is deleted. */
export async function clearLastCheckedStoreIfMatches(
  ctx: MutationCtx,
  groupId: Id<"groups">,
  storeId: Id<"stores">,
) {
  const existing = await ctx.db
    .query("expenseSettings")
    .withIndex("by_groupId", (q) => q.eq("groupId", groupId))
    .unique();
  if (existing && existing.lastCheckedStoreId === storeId) {
    await ctx.db.patch("expenseSettings", existing._id, {
      lastCheckedStoreId: undefined,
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
    const resolved = resolveDefaultShares(
      members.map((m) => m.user._id),
      doc,
    );
    const lastCheckedStoreName = await resolveLastCheckedStoreName(
      ctx,
      args.groupId,
      doc,
    );
    return {
      ...resolved,
      lastCheckedStoreName,
    };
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

export const overview = authedQuery({
  args: { groupId: v.id("groups") },
  returns: overviewResultValidator,
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);

    const [members, settingsDoc, rawEntries] = await Promise.all([
      loadGroupMembers(ctx, args.groupId),
      ctx.db
        .query("expenseSettings")
        .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
        .unique(),
      ctx.db
        .query("expenses")
        .withIndex("by_groupId_and_paidAt", (q) =>
          q.eq("groupId", args.groupId),
        )
        .order("desc")
        .take(MAX_EXPENSES_PER_GROUP),
    ]);

    const memberIds = members.map((m) => m.user._id);
    const currentMemberSet = new Set<Id<"users">>(memberIds);
    const resolvedSettings = resolveDefaultShares(memberIds, settingsDoc);
    const lastCheckedStoreName = await resolveLastCheckedStoreName(
      ctx,
      args.groupId,
      settingsDoc,
    );

    // Map all referenced user IDs (current members + any former members in history).
    const usersById = new Map<Id<"users">, { name: string; image?: string }>();
    for (const m of members) {
      usersById.set(m.user._id, { name: m.user.name, image: m.user.image });
    }
    const missingIds = new Set<Id<"users">>();
    for (const entry of rawEntries) {
      if (!usersById.has(entry.paidBy)) {
        missingIds.add(entry.paidBy);
      }
      for (const split of entry.splits) {
        if (!usersById.has(split.userId)) {
          missingIds.add(split.userId);
        }
      }
    }
    if (missingIds.size > 0) {
      await Promise.all(
        [...missingIds].map(async (userId) => {
          const user = await ctx.db.get("users", userId);
          usersById.set(userId, {
            name: user?.name ?? "",
            image: user?.image,
          });
        }),
      );
    }

    const nameOf = (userId: Id<"users">) => usersById.get(userId)?.name ?? "";

    const totalExpensesMinor = rawEntries.reduce(
      (sum, entry) =>
        entry.kind === "expense" ? sum + entry.amountMinor : sum,
      0,
    );

    const balanceMap = computeBalances(memberIds, rawEntries);
    const participantIds = Object.keys(balanceMap) as Array<Id<"users">>;
    // Include all current members, plus any former member with a non-zero balance.
    const visibleBalanceIds = participantIds.filter(
      (id) => currentMemberSet.has(id) || balanceMap[id] !== 0,
    );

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

    const entries = rawEntries.map((entry) => ({
      _id: entry._id,
      _creationTime: entry._creationTime,
      kind: entry.kind,
      label: entry.label,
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
    }));

    return {
      ...resolvedSettings,
      lastCheckedStoreName,
      totalExpensesMinor,
      balances,
      settlements,
      entries,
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

    const seen = new Set<string>();
    const candidates: Array<Candidate> = [];

    for (const stat of stats) {
      const rank = queryMatchRank(stat.label, normalizedQuery);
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
      const rank = queryMatchRank(store.name, normalizedQuery);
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
      const rank = queryMatchRank(common, normalizedQuery);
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

    candidates.sort(
      (a, b) =>
        a.matchRank - b.matchRank || a.tier - b.tier || b.score - a.score,
    );

    return candidates.slice(0, limit).map(({ label, reason }) => ({
      label,
      reason,
    }));
  },
});

export const add = authedMutation({
  args: {
    groupId: v.id("groups"),
    label: v.string(),
    amountMinor: v.number(),
    paidBy: v.optional(v.id("users")),
    splitMode: v.optional(splitModeValidator),
    splits: v.optional(v.array(sharePercentageValidator)),
  },
  returns: v.id("expenses"),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    validateAmountMinor(args.amountMinor);
    const label = cleanText(args.label, "Expense label", { max: 120 });

    const [members, settingsDoc, existing] = await Promise.all([
      loadGroupMembers(ctx, args.groupId),
      ctx.db
        .query("expenseSettings")
        .withIndex("by_groupId", (q) => q.eq("groupId", args.groupId))
        .unique(),
      ctx.db
        .query("expenses")
        .withIndex("by_groupId_and_paidAt", (q) =>
          q.eq("groupId", args.groupId),
        )
        .take(MAX_EXPENSES_PER_GROUP),
    ]);

    if (existing.length >= MAX_EXPENSES_PER_GROUP) {
      throw appError("CONFLICT", "This group has reached the expense limit.");
    }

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
    );

    const expenseId = await ctx.db.insert("expenses", {
      groupId: args.groupId,
      kind: "expense",
      label,
      amountMinor: args.amountMinor,
      paidBy,
      splitMode,
      splits,
      paidAt: Date.now(),
      createdBy: ctx.user._id,
    });
    await recordLabelUsage(ctx, args.groupId, label);
    return expenseId;
  },
});

export const update = authedMutation({
  args: {
    expenseId: v.id("expenses"),
    label: v.string(),
    amountMinor: v.number(),
    paidBy: v.id("users"),
    splitMode: splitModeValidator,
    splits: v.optional(v.array(sharePercentageValidator)),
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
    const label = cleanText(args.label, "Expense label", { max: 120 });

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
    );

    await ctx.db.patch("expenses", expense._id, {
      label,
      amountMinor: args.amountMinor,
      paidBy: args.paidBy,
      splitMode,
      splits,
    });
    if (normalizeItemName(label) !== normalizeItemName(expense.label)) {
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

    const [members, existing] = await Promise.all([
      loadGroupMembers(ctx, args.groupId),
      ctx.db
        .query("expenses")
        .withIndex("by_groupId_and_paidAt", (q) =>
          q.eq("groupId", args.groupId),
        )
        .take(MAX_EXPENSES_PER_GROUP),
    ]);

    if (existing.length >= MAX_EXPENSES_PER_GROUP) {
      throw appError("CONFLICT", "This group has reached the expense limit.");
    }

    // Allow settling between current members or former members who have expenses in this group.
    const knownUsers = new Set<Id<"users">>(members.map((m) => m.user._id));
    for (const entry of existing) {
      knownUsers.add(entry.paidBy);
      for (const s of entry.splits) {
        knownUsers.add(s.userId);
      }
    }
    if (!knownUsers.has(args.fromUserId) || !knownUsers.has(args.toUserId)) {
      throw appError(
        "INVALID_ARGUMENT",
        "Reimbursement participants must belong to the group.",
      );
    }

    return await ctx.db.insert("expenses", {
      groupId: args.groupId,
      kind: "settlement",
      label: "Remboursement",
      amountMinor: args.amountMinor,
      paidBy: args.fromUserId,
      splitMode: "percentage",
      splits: [
        {
          userId: args.toUserId,
          amountMinor: args.amountMinor,
          percentage: 100,
        },
      ],
      paidAt: Date.now(),
      createdBy: ctx.user._id,
    });
  },
});

export const remove = authedMutation({
  args: { expenseId: v.id("expenses") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const expense = await ctx.db.get("expenses", args.expenseId);
    if (!expense) {
      throw appError("NOT_FOUND", "Expense not found.");
    }
    await requireMember(ctx, expense.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    await ctx.db.delete("expenses", expense._id);
    return null;
  },
});
