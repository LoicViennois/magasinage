import { v } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { appError } from "./lib/errors";
import { requireMember } from "./lib/access";
import {
  authedMutation,
  authedQuery,
  requireAccount,
  requireAdmin,
} from "./lib/functions";
import {
  DEFAULT_ITEM_EMOJI,
  buildOverrideMap,
  lookupOverrideEmoji,
  matchDefaultEmoji,
  sharesOverrideKey,
  singularKeyVariants,
} from "./lib/itemEmoji";
import { normalizeItemName } from "./lib/itemText";
import { enforceRateLimit } from "./lib/rateLimit";
import { cleanText } from "./lib/validation";

const MAX_EMOJI_OVERRIDES = 1000;
const MAX_PENDING_EMOJIS = 200;
const MAX_FORGOTTEN_STATS = 500;
const MAX_HISTORY_MATCHES = 100;
const MAX_HISTORY_RESULTS = 30;

const overrideValidator = v.object({
  _id: v.id("emojiOverrides"),
  _creationTime: v.number(),
  normalizedText: v.string(),
  label: v.string(),
  emoji: v.string(),
  defaultEmoji: v.optional(v.string()),
});

const pendingValidator = v.object({
  _id: v.id("pendingEmojis"),
  _creationTime: v.number(),
  normalizedText: v.string(),
  label: v.string(),
  count: v.number(),
  lastSeenAt: v.number(),
});

/** Loads all global custom emoji override rows (bounded). */
export async function loadOverrides(ctx: QueryCtx) {
  return await ctx.db
    .query("emojiOverrides")
    .withIndex("by_normalizedText")
    .take(MAX_EMOJI_OVERRIDES);
}

/** Loads all global custom emoji overrides into a fast lookup map. */
export async function loadOverridesMap(
  ctx: QueryCtx,
): Promise<Map<string, string>> {
  return buildOverrideMap(await loadOverrides(ctx));
}

/** Resolves the live display emoji for an item label given the override map. */
export function resolveDisplayEmoji(
  text: string,
  overrides: ReadonlyMap<string, string>,
): string {
  return (
    lookupOverrideEmoji(text, overrides) ??
    matchDefaultEmoji(text) ??
    DEFAULT_ITEM_EMOJI
  );
}

/**
 * Records an item that has no recognised emoji in the pending queue, so the
 * administrator can give it one or forget it. Counts it again when it is
 * already queued.
 */
async function recordPending(ctx: MutationCtx, text: string) {
  const normalizedText = normalizeItemName(text);
  const pending = await ctx.db
    .query("pendingEmojis")
    .withIndex("by_lastSeenAt")
    .take(MAX_PENDING_EMOJIS);
  const existingPending = pending.find((row) =>
    sharesOverrideKey(row.label, text),
  );
  const now = Date.now();
  if (existingPending) {
    await ctx.db.patch("pendingEmojis", existingPending._id, {
      count: existingPending.count + 1,
      lastSeenAt: now,
    });
  } else if (pending.length < MAX_PENDING_EMOJIS) {
    await ctx.db.insert("pendingEmojis", {
      normalizedText,
      label: text,
      count: 1,
      lastSeenAt: now,
    });
  }
}

/**
 * Resolves the emoji for a newly added item. Uses the exact same override
 * lookup as `items.list` (including singular/plural matching). If neither a
 * global override nor a default catalog keyword matches, records the item in
 * `pendingEmojis` so the administrator can assign it a custom emoji.
 */
export async function resolveItemEmojiForAdd(
  ctx: MutationCtx,
  text: string,
): Promise<string> {
  const overrides = await loadOverridesMap(ctx);
  const overrideEmoji = lookupOverrideEmoji(text, overrides);
  if (overrideEmoji !== undefined) {
    return overrideEmoji;
  }

  const defaultEmoji = matchDefaultEmoji(text);
  if (defaultEmoji !== null) {
    return defaultEmoji;
  }

  await recordPending(ctx, text);

  return DEFAULT_ITEM_EMOJI;
}

/** Admin only: pending unknown items and custom emoji overrides. */
export const get = authedQuery({
  args: {},
  returns: v.object({
    pending: v.array(pendingValidator),
    overrides: v.array(overrideValidator),
  }),
  handler: async (ctx) => {
    requireAdmin(ctx.user);
    const [rawPending, overrides] = await Promise.all([
      ctx.db
        .query("pendingEmojis")
        .withIndex("by_lastSeenAt")
        .order("desc")
        .take(MAX_PENDING_EMOJIS),
      ctx.db
        .query("emojiOverrides")
        .withIndex("by_normalizedText")
        .take(MAX_EMOJI_OVERRIDES),
    ]);
    overrides.sort((a, b) => a.label.localeCompare(b.label, "fr"));
    const overrideMap = buildOverrideMap(overrides);
    const pending = rawPending.filter(
      (row) => lookupOverrideEmoji(row.label, overrideMap) === undefined,
    );
    return { pending, overrides };
  },
});

/**
 * Admin only: finds the items that groups remember (and so may suggest) by
 * name, deduplicated by normalized text, with the emoji they display. This
 * reaches any suggested item, whether or not it is pending or custom.
 */
export const searchHistory = authedQuery({
  args: { search: v.string() },
  returns: v.array(
    v.object({
      normalizedText: v.string(),
      label: v.string(),
      emoji: v.string(),
    }),
  ),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    const search = args.search.trim().slice(0, 200);
    if (!search) {
      return [];
    }
    const [matches, overrides] = await Promise.all([
      ctx.db
        .query("itemStats")
        .withSearchIndex("search_text", (q) => q.search("text", search))
        .take(MAX_HISTORY_MATCHES),
      loadOverridesMap(ctx),
    ]);
    const results = new Map<
      string,
      { normalizedText: string; label: string; emoji: string }
    >();
    for (const stat of matches) {
      if (results.has(stat.normalizedText)) {
        continue;
      }
      results.set(stat.normalizedText, {
        normalizedText: stat.normalizedText,
        label: stat.text,
        emoji: resolveDisplayEmoji(stat.text, overrides),
      });
      if (results.size >= MAX_HISTORY_RESULTS) {
        break;
      }
    }
    return [...results.values()];
  },
});

/**
 * Saves a custom emoji for an item label, shared by every group: it replaces
 * any earlier custom emoji for that name and clears the matching pending rows.
 */
async function saveOverride(
  ctx: MutationCtx,
  rawLabel: string,
  rawEmoji: string,
) {
  const label = cleanText(rawLabel, "Item", { max: 200 });
  const emoji = cleanText(rawEmoji, "Emoji", { max: 16 });
  const normalizedText = normalizeItemName(label);
  const defaultEmoji = matchDefaultEmoji(label) ?? undefined;

  const existing = await ctx.db
    .query("emojiOverrides")
    .withIndex("by_normalizedText", (q) =>
      q.eq("normalizedText", normalizedText),
    )
    .unique();
  if (existing) {
    await ctx.db.patch("emojiOverrides", existing._id, {
      label,
      emoji,
      defaultEmoji,
    });
  } else {
    const saved = await ctx.db
      .query("emojiOverrides")
      .withIndex("by_normalizedText")
      .take(MAX_EMOJI_OVERRIDES);
    if (saved.length >= MAX_EMOJI_OVERRIDES) {
      throw appError("CONFLICT", "The emoji catalog is full.");
    }
    await ctx.db.insert("emojiOverrides", {
      normalizedText,
      label,
      emoji,
      defaultEmoji,
    });
  }

  const coveredByOverride = buildOverrideMap([{ normalizedText, emoji }]);
  const pending = await ctx.db
    .query("pendingEmojis")
    .withIndex("by_lastSeenAt")
    .take(MAX_PENDING_EMOJIS);
  for (const row of pending) {
    if (lookupOverrideEmoji(row.label, coveredByOverride) !== undefined) {
      await ctx.db.delete("pendingEmojis", row._id);
    }
  }
}

/**
 * Admin only: assigns a custom emoji to an item label (either overriding a
 * default emoji or resolving a pending unknown item).
 */
export const setOverride = authedMutation({
  args: { label: v.string(), emoji: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    await saveOverride(ctx, args.label, args.emoji);
    return null;
  },
});

/**
 * Any member with an account (not a guest) changes the emoji of an item of
 * their group from the list. The emoji is saved under the item's name, so it
 * applies to every item of that name in every group.
 */
export const setItemEmoji = authedMutation({
  args: { itemId: v.id("items"), emoji: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAccount(ctx.user);
    const item = await ctx.db.get("items", args.itemId);
    if (!item) {
      throw appError("NOT_FOUND", "Item not found.");
    }
    await requireMember(ctx, item.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    await saveOverride(ctx, item.text, args.emoji);
    return null;
  },
});

/**
 * Admin only: removes a custom emoji override, restoring any default emoji,
 * or putting the item back in the pending queue when it has none.
 */
export const removeOverride = authedMutation({
  args: { normalizedText: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const normalizedText = normalizeItemName(args.normalizedText);
    const existing = await ctx.db
      .query("emojiOverrides")
      .withIndex("by_normalizedText", (q) =>
        q.eq("normalizedText", normalizedText),
      )
      .unique();
    if (existing) {
      await ctx.db.delete("emojiOverrides", existing._id);
      // With no automatic emoji to fall back on, the item is pending again.
      if (matchDefaultEmoji(existing.label) === null) {
        await recordPending(ctx, existing.label);
      }
    }
    return null;
  },
});

/** Deletes an item's history in every group, so it is no longer suggested. */
async function forgetItemStats(ctx: MutationCtx, normalizedText: string) {
  for (const key of [normalizedText, ...singularKeyVariants(normalizedText)]) {
    const stats = await ctx.db
      .query("itemStats")
      .withIndex("by_normalizedText", (q) => q.eq("normalizedText", key))
      .take(MAX_FORGOTTEN_STATS);
    for (const stat of stats) {
      await ctx.db.delete("itemStats", stat._id);
    }
  }
}

/**
 * Admin only: dismisses a pending unknown item. The item is forgotten: it
 * leaves the queue and its history in every group, so it is no longer
 * suggested. Items already on a list stay there.
 */
export const dismissPending = authedMutation({
  args: { normalizedText: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const normalizedText = normalizeItemName(args.normalizedText);
    const pending = await ctx.db
      .query("pendingEmojis")
      .withIndex("by_normalizedText", (q) =>
        q.eq("normalizedText", normalizedText),
      )
      .unique();
    if (pending) {
      await ctx.db.delete("pendingEmojis", pending._id);
    }
    await forgetItemStats(ctx, normalizedText);
    return null;
  },
});

/**
 * Admin only: forgets an item that has a custom emoji. Its custom emoji, its
 * pending row and its history in every group are deleted, so it is no longer
 * suggested. Items already on a list stay there, with their automatic emoji.
 */
export const forgetItem = authedMutation({
  args: { normalizedText: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const normalizedText = normalizeItemName(args.normalizedText);
    const override = await ctx.db
      .query("emojiOverrides")
      .withIndex("by_normalizedText", (q) =>
        q.eq("normalizedText", normalizedText),
      )
      .unique();
    if (override) {
      await ctx.db.delete("emojiOverrides", override._id);
    }
    const pending = await ctx.db
      .query("pendingEmojis")
      .withIndex("by_normalizedText", (q) =>
        q.eq("normalizedText", normalizedText),
      )
      .unique();
    if (pending) {
      await ctx.db.delete("pendingEmojis", pending._id);
    }
    await forgetItemStats(ctx, normalizedText);
    return null;
  },
});
