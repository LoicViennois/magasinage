import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import { createUser, setup } from "./test.setup";

describe("migrations.migrateLegacyStores", () => {
  test("migrates legacy store headings into stores table, assigns items and itemOrders, and is idempotent", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana", "admin");
    const groupId = await ana.as.mutation(api.groups.create, {
      name: "Famille",
    });

    // Seed legacy data directly: unstored item, two legacy store headings with
    // items underneath, a remembered itemOrder without storeId, and a stray
    // completed store heading.
    await t.run(async (ctx) => {
      await ctx.db.insert("items", {
        groupId,
        text: "Lait",
        completed: false,
        createdBy: ana.userId,
        order: 0,
      });
      await ctx.db.insert("items", {
        groupId,
        text: "Picard",
        completed: false,
        createdBy: ana.userId,
        order: 1,
        kind: "store",
      });
      await ctx.db.insert("items", {
        groupId,
        text: "Pois surgelés",
        completed: false,
        createdBy: ana.userId,
        order: 2,
      });
      await ctx.db.insert("items", {
        groupId,
        text: "Boulangerie",
        completed: false,
        createdBy: ana.userId,
        order: 3,
        kind: "store",
      });
      await ctx.db.insert("items", {
        groupId,
        text: "Baguette",
        completed: false,
        createdBy: ana.userId,
        order: 4,
      });
      await ctx.db.insert("items", {
        groupId,
        text: "Ancien magasin",
        completed: true,
        createdBy: ana.userId,
        order: 5,
        kind: "store",
      });
      await ctx.db.insert("itemOrders", {
        groupId,
        normalizedText: "baguette",
        rank: 1,
      });
    });

    // Even before the migration runs, items.list hides legacy store headings
    // and satisfies its return validator.
    const beforeList = await ana.as.query(api.items.list, { groupId });
    expect(beforeList.active.map((i) => i.text)).toEqual([
      "Lait",
      "Pois surgelés",
      "Baguette",
    ]);
    expect(beforeList.completed).toEqual([]);

    // Run migration.
    const first = await t.mutation(internal.migrations.migrateLegacyStores, {});
    expect(first).toEqual({
      groupsMigrated: 1,
      storesCreated: 2,
      itemsAssigned: 2,
      legacyRowsDeleted: 3,
    });

    const stores = await ana.as.query(api.stores.list, { groupId });
    expect(stores.map((s) => ({ name: s.name, order: s.order }))).toEqual([
      { name: "Picard", order: 0 },
      { name: "Boulangerie", order: 1 },
    ]);

    const afterList = await ana.as.query(api.items.list, { groupId });
    const byText = new Map(afterList.active.map((i) => [i.text, i]));
    expect(byText.get("Lait")?.storeId).toBeUndefined();
    expect(byText.get("Pois surgelés")?.storeId).toBe(stores[0]._id);
    expect(byText.get("Baguette")?.storeId).toBe(stores[1]._id);

    // Remembered order was backfilled with the storeId.
    const orderRow = await t.run(async (ctx) =>
      ctx.db
        .query("itemOrders")
        .withIndex("by_groupId_and_normalizedText", (q) =>
          q.eq("groupId", groupId).eq("normalizedText", "baguette"),
        )
        .unique(),
    );
    expect(orderRow?.storeId).toBe(stores[1]._id);

    // No legacy `kind` rows remain in the items table.
    const remainingLegacy = await t.run(async (ctx) => {
      const all = await ctx.db.query("items").collect();
      return all.filter((i) => i.kind !== undefined);
    });
    expect(remainingLegacy).toEqual([]);

    // Running the migration a second time is a safe no-op.
    const second = await t.mutation(
      internal.migrations.migrateLegacyStores,
      {},
    );
    expect(second).toEqual({
      groupsMigrated: 0,
      storesCreated: 0,
      itemsAssigned: 0,
      legacyRowsDeleted: 0,
    });
  });
});
