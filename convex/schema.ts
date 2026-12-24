import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { roleValidator } from "./lib/access";
import {
  currencyValidator,
  expenseKindValidator,
  expenseSplitModeValidator,
  expenseSplitValidator,
  sharePercentageValidator,
  splitModeValidator,
} from "./lib/expenseValidators";
import { userKindValidator } from "./lib/profiles";

export default defineSchema({
  // App-side user profiles, mirrored from Better Auth by the triggers in
  // betterAuth/auth.ts. Reference users with `v.id("users")`.
  users: defineTable({
    authId: v.string(),
    name: v.string(),
    email: v.string(),
    image: v.optional(v.string()),
    kind: userKindValidator,
  })
    .index("by_authId", ["authId"])
    .index("by_email", ["email"])
    .index("by_kind", ["kind"]),

  // A group is the sharing boundary: every shared document belongs to one,
  // and access is granted through a membership.
  groups: defineTable({
    name: v.string(),
    createdBy: v.id("users"),
  }),

  memberships: defineTable({
    groupId: v.id("groups"),
    userId: v.id("users"),
    role: roleValidator,
    // Index in the member color palette, different for each member of the
    // group while colors last. Memberships from before colors existed have
    // none until `fillMemberColors` runs.
    color: v.optional(v.number()),
  })
    .index("by_groupId_and_userId", ["groupId", "userId"])
    .index("by_userId", ["userId"]),

  // Shareable invite links. A link can be used by several people until it
  // expires or is revoked.
  invitations: defineTable({
    groupId: v.id("groups"),
    token: v.string(),
    createdBy: v.id("users"),
    expiresAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_groupId", ["groupId"]),

  // Single-use links, created by the admin, to create an account without
  // joining a group first.
  signupInvitations: defineTable({
    token: v.string(),
    // Required on creation; links created before names existed have none.
    name: v.optional(v.string()),
    createdBy: v.id("users"),
    expiresAt: v.number(),
    usedBy: v.optional(v.id("users")),
    usedAt: v.optional(v.number()),
  })
    .index("by_token", ["token"])
    // Lists the admin's links newest first (sorted by _creationTime).
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes
    .index("by_createdBy", ["createdBy"])
    // Finds the pending links, oldest expiry first.
    .index("by_createdBy_and_usedBy_and_expiresAt", [
      "createdBy",
      "usedBy",
      "expiresAt",
    ]),

  // Secondary lists of a group (LST-001), next to its main list, which has no
  // document: what belongs to it has no `listId`.
  lists: defineTable({
    groupId: v.id("groups"),
    name: v.string(),
  }).index("by_groupId", ["groupId"]),

  // Stores per list (e.g. Carrefour, Boulangerie, Pharmacie).
  stores: defineTable({
    groupId: v.id("groups"),
    // The secondary list it belongs to; none for the main list.
    listId: v.optional(v.id("lists")),
    name: v.string(),
    order: v.number(),
    createdBy: v.id("users"),
    // Chosen or guessed from the name at creation. Stores created before
    // emojis existed have none and fall back to the guess on display.
    emoji: v.optional(v.string()),
    // The id the device that added it gave it, before it was sent (OFF-002).
    clientId: v.optional(v.string()),
  }).index("by_groupId_and_listId_and_order", ["groupId", "listId", "order"]),

  // Demo feature: a shared checklist per group (shopping list, chores…).
  items: defineTable({
    groupId: v.id("groups"),
    // The secondary list it belongs to; none for the main list.
    listId: v.optional(v.id("lists")),
    text: v.string(),
    completed: v.boolean(),
    createdBy: v.id("users"),
    // Place in the list, shared by the group. Items created before the
    // order existed have none: they sort first, by creation time.
    order: v.optional(v.number()),
    // Auto-assigned or user-chosen emoji. Items created before emojis existed
    // have none and fall back to the automatic guess on display.
    emoji: v.optional(v.string()),
    // Optional store this item belongs to.
    storeId: v.optional(v.id("stores")),
    // When the item was checked off. Items checked before this existed have
    // none and sort after timestamped ones.
    completedAt: v.optional(v.number()),
    // The id the device that added it gave it, before it was sent (OFF-002).
    clientId: v.optional(v.string()),
  })
    .index("by_groupId_and_listId_and_completed_and_order", [
      "groupId",
      "listId",
      "completed",
      "order",
    ])
    .index("by_groupId_and_listId_and_completed_and_completedAt", [
      "groupId",
      "listId",
      "completed",
      "completedAt",
    ]),

  // Remembered buying order and store per list, updated when members manually
  // move items so re-added items return to their store and order.
  itemOrders: defineTable({
    groupId: v.id("groups"),
    // The secondary list it belongs to; none for the main list.
    listId: v.optional(v.id("lists")),
    normalizedText: v.string(),
    rank: v.number(),
    storeId: v.optional(v.id("stores")),
  })
    .index("by_groupId_and_listId_and_normalizedText", [
      "groupId",
      "listId",
      "normalizedText",
    ])
    .index("by_groupId_and_listId_and_rank", ["groupId", "listId", "rank"]),

  // The emoji a group chose for an item name, from the list or its catalog.
  // Other groups keep the automatic emoji.
  groupEmojis: defineTable({
    groupId: v.id("groups"),
    normalizedText: v.string(),
    label: v.string(),
    emoji: v.string(),
  }).index("by_groupId_and_normalizedText", ["groupId", "normalizedText"]),

  // Per-group frequency of added items, powering common-item suggestions.
  itemStats: defineTable({
    groupId: v.id("groups"),
    normalizedText: v.string(),
    text: v.string(),
    count: v.number(),
    lastAddedAt: v.number(),
  })
    .index("by_groupId_and_normalizedText", ["groupId", "normalizedText"])
    .index("by_groupId_and_count", ["groupId", "count"]),

  // Symmetric co-occurrence counts (itemA < itemB) for items added on the
  // same list, so items often bought together are suggested first.
  itemCooccurrences: defineTable({
    groupId: v.id("groups"),
    itemA: v.string(),
    itemB: v.string(),
    count: v.number(),
  })
    .index("by_groupId_and_itemA_and_itemB", ["groupId", "itemA", "itemB"])
    .index("by_groupId_and_itemB", ["groupId", "itemB"]),

  // Per-group settings for shared expenses: currency and default member split.
  expenseSettings: defineTable({
    groupId: v.id("groups"),
    currency: currencyValidator,
    splitMode: splitModeValidator,
    defaultShares: v.array(sharePercentageValidator),
  }).index("by_groupId", ["groupId"]),

  // Shared expenses and validated reimbursements for a group.
  expenses: defineTable({
    groupId: v.id("groups"),
    kind: expenseKindValidator,
    label: v.string(),
    amountMinor: v.number(),
    paidBy: v.id("users"),
    splitMode: expenseSplitModeValidator,
    splits: v.array(expenseSplitValidator),
    paidAt: v.number(),
    createdBy: v.id("users"),
    // Chosen, or taken from the store or the label when the expense is saved.
    // Expenses created before emojis existed have none and fall back to the
    // same guess on display. Reimbursements have none.
    emoji: v.optional(v.string()),
    // The id the device that added it gave it, before it was sent (OFF-002).
    clientId: v.optional(v.string()),
    // Names the last edit, so that a change made from an older one is refused
    // (OFF-004). Expenses not edited since versions exist may have none.
    version: v.optional(v.string()),
  })
    .index("by_groupId_and_paidAt", ["groupId", "paidAt"])
    .index("by_groupId_and_kind_and_paidAt", ["groupId", "kind", "paidAt"]),

  // Expenses and reimbursements just removed, kept for a few minutes so the
  // removal can be undone (EXP-011), then purged.
  removedExpenses: defineTable({
    groupId: v.id("groups"),
    kind: expenseKindValidator,
    label: v.string(),
    amountMinor: v.number(),
    paidBy: v.id("users"),
    splitMode: expenseSplitModeValidator,
    splits: v.array(expenseSplitValidator),
    paidAt: v.number(),
    createdBy: v.id("users"),
    emoji: v.optional(v.string()),
    clientId: v.optional(v.string()),
    version: v.optional(v.string()),
  }).index("by_groupId", ["groupId"]),

  // Stores just deleted, kept for a few minutes so the deletion can be undone
  // (MAG-001), then purged. The ids are what the store held.
  removedStores: defineTable({
    groupId: v.id("groups"),
    // The secondary list it belongs to; none for the main list.
    listId: v.optional(v.id("lists")),
    name: v.string(),
    order: v.number(),
    createdBy: v.id("users"),
    emoji: v.optional(v.string()),
    clientId: v.optional(v.string()),
    itemIds: v.array(v.id("items")),
    itemOrderIds: v.array(v.id("itemOrders")),
  }).index("by_groupId", ["groupId"]),

  // Changes received with an id, and what they returned, so that one sent
  // again is not applied twice (OFF-002, lib/applyOnce.ts). Purged by age.
  appliedChanges: defineTable({
    userId: v.id("users"),
    changeId: v.string(),
    result: v.union(v.string(), v.null()),
  }).index("by_userId_and_changeId", ["userId", "changeId"]),

  // Incrementally maintained totals for a group's shared expenses.
  expenseTotals: defineTable({
    groupId: v.id("groups"),
    totalExpensesMinor: v.number(),
    entryCount: v.number(),
  }).index("by_groupId", ["groupId"]),

  // Incrementally maintained net balance per user in a group.
  expenseBalances: defineTable({
    groupId: v.id("groups"),
    userId: v.id("users"),
    balanceMinor: v.number(),
  }).index("by_groupId_and_userId", ["groupId", "userId"]),

  // Per-group frequency of expense labels, powering common-label suggestions.
  expenseLabelStats: defineTable({
    groupId: v.id("groups"),
    normalizedLabel: v.string(),
    label: v.string(),
    count: v.number(),
    lastUsedAt: v.number(),
  })
    .index("by_groupId_and_normalizedLabel", ["groupId", "normalizedLabel"])
    .index("by_groupId_and_count", ["groupId", "count"]),
});
