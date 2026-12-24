import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { requireMember } from "./lib/access";
import { applyOnce, changeIdArg } from "./lib/applyOnce";
import { appError } from "./lib/errors";
import { authedMutation, authedQuery, requireAccount } from "./lib/functions";
import {
  DEFAULT_CATALOG_ITEMS,
  DEFAULT_ITEM_EMOJI,
  buildOverrideMap,
  resolveDisplayEmoji,
  lookupOverrideEmoji,
  matchDefaultEmoji,
  singularKeyVariants,
} from "./lib/itemEmoji";
import { normalizeItemName } from "./lib/itemText";
import { enforceRateLimit } from "./lib/rateLimit";
import { secondaryLists } from "./lib/lists";
import { cleanText } from "./lib/validation";

// Bounds per group, so every read stays small.
const MAX_GROUP_EMOJIS = 1000;
const MAX_GROUP_ITEMS = 1000;

/** A name and its singular variants, the keys two labels are matched on. */
function itemKeys(normalizedText: string): Array<string> {
  return [normalizedText, ...singularKeyVariants(normalizedText)];
}

/** Every key of the default items: they cannot be forgotten. */
const DEFAULT_KEYS: ReadonlySet<string> = new Set(
  DEFAULT_CATALOG_ITEMS.flatMap((item) => itemKeys(item.normalizedText)),
);

/** Loads the emojis a group chose for its items (bounded). */
export async function loadGroupEmojis(ctx: QueryCtx, groupId: Id<"groups">) {
  return await ctx.db
    .query("groupEmojis")
    .withIndex("by_groupId_and_normalizedText", (q) => q.eq("groupId", groupId))
    .take(MAX_GROUP_EMOJIS);
}

/** Loads the emojis a group chose for its items into a fast lookup map. */
export async function loadGroupEmojiMap(
  ctx: QueryCtx,
  groupId: Id<"groups">,
): Promise<Map<string, string>> {
  return buildOverrideMap(await loadGroupEmojis(ctx, groupId));
}

/** The emoji stored on a newly added item of a group. */
export async function resolveItemEmojiForAdd(
  ctx: QueryCtx,
  groupId: Id<"groups">,
  text: string,
): Promise<string> {
  return resolveDisplayEmoji(text, await loadGroupEmojiMap(ctx, groupId));
}

/**
 * Any member with an account (not a guest) chooses the emoji of an item for
 * their group, from the list or the group's catalog. It applies to every item
 * of that name in the group, now and later; other groups keep theirs.
 */
export const setEmoji = authedMutation({
  args: {
    ...changeIdArg,
    groupId: v.id("groups"),
    label: v.string(),
    emoji: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) =>
    await applyOnce(ctx, args.changeId, async () => {
      requireAccount(ctx.user);
      await requireMember(ctx, args.groupId, ctx.user);
      await enforceRateLimit(ctx, "write", ctx.user._id);
      const label = cleanText(args.label, "Item", { max: 200 });
      const emoji = cleanText(args.emoji, "Emoji", { max: 16 });
      const normalizedText = normalizeItemName(label);

      const existing = await ctx.db
        .query("groupEmojis")
        .withIndex("by_groupId_and_normalizedText", (q) =>
          q.eq("groupId", args.groupId).eq("normalizedText", normalizedText),
        )
        .unique();
      if (existing) {
        await ctx.db.patch("groupEmojis", existing._id, { label, emoji });
        return null;
      }
      const saved = await loadGroupEmojis(ctx, args.groupId);
      if (saved.length >= MAX_GROUP_EMOJIS) {
        throw appError(
          "TOO_MANY_EMOJIS",
          "This group has chosen too many emojis.",
        );
      }
      await ctx.db.insert("groupEmojis", {
        groupId: args.groupId,
        normalizedText,
        label,
        emoji,
      });
      return null;
    }),
});

const catalogEntryValidator = v.object({
  normalizedText: v.string(),
  label: v.string(),
  emoji: v.string(),
  /** A default item of the app: it cannot be forgotten. */
  isDefault: v.boolean(),
  /** The group chose this emoji. */
  isCustom: v.boolean(),
});

/**
 * The group's catalog: the app's default items, then the items the group
 * added or chose an emoji for, each once, with the group's emoji.
 */
export const forGroup = authedQuery({
  args: { groupId: v.id("groups") },
  returns: v.array(catalogEntryValidator),
  handler: async (ctx, args) => {
    await requireMember(ctx, args.groupId, ctx.user);
    const [emojis, stats] = await Promise.all([
      loadGroupEmojis(ctx, args.groupId),
      ctx.db
        .query("itemStats")
        .withIndex("by_groupId_and_count", (q) => q.eq("groupId", args.groupId))
        .order("desc")
        .take(MAX_GROUP_ITEMS),
    ]);
    const chosen = buildOverrideMap(emojis);
    const seen = new Set<string>();
    const entries: Array<{
      normalizedText: string;
      label: string;
      emoji: string;
      isDefault: boolean;
      isCustom: boolean;
    }> = [];
    const push = (label: string, isDefault: boolean, fallback?: string) => {
      const normalizedText = normalizeItemName(label);
      const keys = itemKeys(normalizedText);
      if (!normalizedText || keys.some((key) => seen.has(key))) {
        return;
      }
      for (const key of keys) {
        seen.add(key);
      }
      const custom = lookupOverrideEmoji(label, chosen);
      entries.push({
        normalizedText,
        label,
        emoji:
          custom ?? fallback ?? matchDefaultEmoji(label) ?? DEFAULT_ITEM_EMOJI,
        isDefault,
        isCustom: custom !== undefined,
      });
    };
    for (const item of DEFAULT_CATALOG_ITEMS) {
      push(item.label, true, item.emoji);
    }
    for (const stat of stats) {
      push(stat.text, false);
    }
    for (const row of emojis) {
      push(row.label, false);
    }
    return entries;
  },
});

/**
 * Any member with an account forgets one of the group's own items: its
 * history, remembered place and chosen emoji in this group go, so it leaves
 * the catalog and is no longer suggested. Items on the list stay; default
 * items cannot be forgotten.
 */
export const forget = authedMutation({
  args: { groupId: v.id("groups"), normalizedText: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAccount(ctx.user);
    await requireMember(ctx, args.groupId, ctx.user);
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const normalizedText = normalizeItemName(args.normalizedText);
    const keys = itemKeys(normalizedText);
    if (keys.some((key) => DEFAULT_KEYS.has(key))) {
      throw appError("DEFAULT_ITEM", "Default items cannot be forgotten.");
    }
    const lists = await secondaryLists(ctx, args.groupId);
    const listIds = [undefined, ...lists.map((list) => list._id)];
    for (const key of keys) {
      const stat = await ctx.db
        .query("itemStats")
        .withIndex("by_groupId_and_normalizedText", (q) =>
          q.eq("groupId", args.groupId).eq("normalizedText", key),
        )
        .unique();
      if (stat) {
        await ctx.db.delete("itemStats", stat._id);
      }
      const chosen = await ctx.db
        .query("groupEmojis")
        .withIndex("by_groupId_and_normalizedText", (q) =>
          q.eq("groupId", args.groupId).eq("normalizedText", key),
        )
        .unique();
      if (chosen) {
        await ctx.db.delete("groupEmojis", chosen._id);
      }
      // Each list remembers its own place and store for the item.
      for (const listId of listIds) {
        const order = await ctx.db
          .query("itemOrders")
          .withIndex("by_groupId_and_listId_and_normalizedText", (q) =>
            q
              .eq("groupId", args.groupId)
              .eq("listId", listId)
              .eq("normalizedText", key),
          )
          .unique();
        if (order) {
          await ctx.db.delete("itemOrders", order._id);
        }
      }
    }
    return null;
  },
});
