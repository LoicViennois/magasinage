import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import { normalizeItemName } from "./lib/itemText";

const MAX_STORES_PER_GROUP = 50;
const MAX_GROUPS_SCAN = 1000;
const MAX_ITEMS_SCAN = 1000;

/**
 * Migrates legacy `items` documents with `kind: "store"` into the dedicated
 * `stores` table, assigns `storeId` to items positioned beneath each legacy
 * store heading, updates matching `itemOrders` entries, and deletes the legacy
 * heading rows. Idempotent: safe to run on every deploy.
 */
export const migrateLegacyStores = internalMutation({
  args: {},
  returns: v.object({
    groupsMigrated: v.number(),
    storesCreated: v.number(),
    itemsAssigned: v.number(),
    legacyRowsDeleted: v.number(),
  }),
  handler: async (ctx) => {
    const groups = await ctx.db.query("groups").take(MAX_GROUPS_SCAN);
    let groupsMigrated = 0;
    let storesCreated = 0;
    let itemsAssigned = 0;
    let legacyRowsDeleted = 0;

    for (const group of groups) {
      const [active, completed] = await Promise.all([
        ctx.db
          .query("items")
          .withIndex("by_groupId_and_completed_and_order", (q) =>
            q.eq("groupId", group._id).eq("completed", false),
          )
          .take(MAX_ITEMS_SCAN),
        ctx.db
          .query("items")
          .withIndex("by_groupId_and_completed_and_order", (q) =>
            q.eq("groupId", group._id).eq("completed", true),
          )
          .take(MAX_ITEMS_SCAN),
      ]);

      const hasLegacyActive = active.some((item) => item.kind === "store");
      const legacyCompleted = completed.filter((item) => item.kind === "store");
      if (!hasLegacyActive && legacyCompleted.length === 0) {
        continue;
      }

      groupsMigrated++;

      const existingStores = await ctx.db
        .query("stores")
        .withIndex("by_groupId_and_order", (q) => q.eq("groupId", group._id))
        .take(MAX_STORES_PER_GROUP);
      const storeByName = new Map<string, Id<"stores">>(
        existingStores.map((store) => [
          normalizeItemName(store.name),
          store._id,
        ]),
      );
      let storeCount = existingStores.length;
      let nextOrder =
        Math.floor(
          existingStores.reduce((max, s) => Math.max(max, s.order), -1),
        ) + 1;

      // Active items come from the index ordered by (order, _creationTime),
      // with undefined orders first, matching the legacy list order.
      let currentStoreId: Id<"stores"> | undefined;
      for (const item of active) {
        if (item.kind === "store") {
          const name = item.text.trim().slice(0, 80);
          const key = normalizeItemName(name);
          if (key.length > 0) {
            let storeId = storeByName.get(key);
            if (!storeId && storeCount < MAX_STORES_PER_GROUP) {
              storeId = await ctx.db.insert("stores", {
                groupId: group._id,
                name,
                order: nextOrder++,
                createdBy: item.createdBy,
              });
              storeByName.set(key, storeId);
              storeCount++;
              storesCreated++;
            }
            currentStoreId = storeId;
          }
          await ctx.db.delete("items", item._id);
          legacyRowsDeleted++;
          continue;
        }

        if (currentStoreId !== undefined && item.storeId === undefined) {
          await ctx.db.patch("items", item._id, { storeId: currentStoreId });
          itemsAssigned++;

          const orderRow = await ctx.db
            .query("itemOrders")
            .withIndex("by_groupId_and_normalizedText", (q) =>
              q
                .eq("groupId", group._id)
                .eq("normalizedText", normalizeItemName(item.text)),
            )
            .unique();
          if (orderRow && orderRow.storeId === undefined) {
            await ctx.db.patch("itemOrders", orderRow._id, {
              storeId: currentStoreId,
            });
          }
        }
      }

      for (const stray of legacyCompleted) {
        await ctx.db.delete("items", stray._id);
        legacyRowsDeleted++;
      }
    }

    return {
      groupsMigrated,
      storesCreated,
      itemsAssigned,
      legacyRowsDeleted,
    };
  },
});
