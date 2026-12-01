import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import { createUser, setup } from "./test.setup";

describe("remembered item order", () => {
  test("remembers relative order after manual sorting regardless of future add order @ORD-001", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await bob.as.mutation(api.invitations.accept, { token });

    const add = (text: string) =>
      ana.as.mutation(api.items.add, { groupId, text });
    const texts = async () =>
      (await bob.as.query(api.items.list, { groupId })).active.map(
        (i) => i.text,
      );

    // Manually sort: put Eggs after Soy yogourt.
    const eggs = await add("Œufs");
    const yogurt = await add("Yaourt soja");
    await ana.as.mutation(api.items.move, {
      itemId: eggs,
      beforeItemId: null,
    });
    expect(await texts()).toEqual(["Yaourt soja", "Œufs"]);

    // Clear both items.
    await ana.as.mutation(api.items.remove, { itemId: eggs });
    await ana.as.mutation(api.items.remove, { itemId: yogurt });

    // Next time, add Eggs first then Soy yogourt (with different casing/accents).
    await bob.as.mutation(api.items.add, { groupId, text: "oeufs" });
    await bob.as.mutation(api.items.add, { groupId, text: "yaourt soja" });
    expect(await texts()).toEqual(["yaourt soja", "oeufs"]);

    // Adding in the other order also keeps Soy yogourt before Eggs.
    for (const item of (await ana.as.query(api.items.list, { groupId }))
      .active) {
      await ana.as.mutation(api.items.remove, { itemId: item._id });
    }
    await add("Yaourt soja");
    await add("Œufs");
    expect(await texts()).toEqual(["Yaourt soja", "Œufs"]);
  });

  test("updating the manual order updates the remembered order @ORD-001", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });

    const add = (text: string) =>
      ana.as.mutation(api.items.add, { groupId, text });
    const texts = async () =>
      (await ana.as.query(api.items.list, { groupId })).active.map(
        (i) => i.text,
      );
    const clearAll = async () => {
      for (const item of (await ana.as.query(api.items.list, { groupId }))
        .active) {
        await ana.as.mutation(api.items.remove, { itemId: item._id });
      }
    };

    // First order: Soy yogourt -> Eggs.
    const eggs1 = await add("Œufs");
    await add("Yaourt soja");
    await ana.as.mutation(api.items.move, {
      itemId: eggs1,
      beforeItemId: null,
    });
    await clearAll();

    // Re-add and reverse: put Eggs before Soy yogourt.
    const eggs2 = await add("Œufs");
    const yogurt2 = await add("Yaourt soja");
    expect(await texts()).toEqual(["Yaourt soja", "Œufs"]);
    await ana.as.mutation(api.items.move, {
      itemId: eggs2,
      beforeItemId: yogurt2,
    });
    expect(await texts()).toEqual(["Œufs", "Yaourt soja"]);

    // Clear and re-add in reverse: Eggs should now stay before Soy yogourt.
    await clearAll();
    await add("Yaourt soja");
    await add("Œufs");
    expect(await texts()).toEqual(["Œufs", "Yaourt soja"]);
  });

  test("preserves transitive order across multiple items and puts unknown items last @ORD-001", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });

    const add = (text: string) =>
      ana.as.mutation(api.items.add, { groupId, text });
    const texts = async () =>
      (await ana.as.query(api.items.list, { groupId })).active.map(
        (i) => i.text,
      );
    const clearAll = async () => {
      for (const item of (await ana.as.query(api.items.list, { groupId }))
        .active) {
        await ana.as.mutation(api.items.remove, { itemId: item._id });
      }
    };

    // Trip 1: Pain before Lait.
    const lait1 = await add("Lait");
    const pain1 = await add("Pain");
    await ana.as.mutation(api.items.move, {
      itemId: pain1,
      beforeItemId: lait1,
    });
    await clearAll();

    // Trip 2: Oeufs after Lait.
    const oeufs2 = await add("Oeufs");
    await add("Lait");
    await ana.as.mutation(api.items.move, {
      itemId: oeufs2,
      beforeItemId: null,
    });
    await clearAll();

    // Trip 3: Add in scrambled order plus a brand-new item ("Savon").
    await add("Oeufs");
    await add("Savon");
    await add("Pain");
    await add("Lait");
    expect(await texts()).toEqual(["Pain", "Lait", "Oeufs", "Savon"]);
  });

  test("remembered order is scoped per group @ORD-001", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupA = await ana.as.mutation(api.groups.create, { name: "A" });
    const groupB = await ana.as.mutation(api.groups.create, { name: "B" });

    const eggsA = await ana.as.mutation(api.items.add, {
      groupId: groupA,
      text: "Œufs",
    });
    await ana.as.mutation(api.items.add, {
      groupId: groupA,
      text: "Yaourt soja",
    });
    await ana.as.mutation(api.items.move, {
      itemId: eggsA,
      beforeItemId: null,
    });

    // Group B has no remembered order, so items stay in insertion order.
    await ana.as.mutation(api.items.add, { groupId: groupB, text: "Œufs" });
    await ana.as.mutation(api.items.add, {
      groupId: groupB,
      text: "Yaourt soja",
    });
    const listB = await ana.as.query(api.items.list, { groupId: groupB });
    expect(listB.active.map((i) => i.text)).toEqual(["Œufs", "Yaourt soja"]);
  });

  test("remembered order does not leak between groups of different users @ORD-001 @GRP-002", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const eve = await createUser(t, "Eve");
    const groupA = await ana.as.mutation(api.groups.create, { name: "A" });
    const groupB = await eve.as.mutation(api.groups.create, { name: "B" });

    // Ana sorts Group A: Yaourt soja -> Œufs.
    const eggsA1 = await ana.as.mutation(api.items.add, {
      groupId: groupA,
      text: "Œufs",
    });
    const yogurtA1 = await ana.as.mutation(api.items.add, {
      groupId: groupA,
      text: "Yaourt soja",
    });
    await ana.as.mutation(api.items.move, {
      itemId: eggsA1,
      beforeItemId: null,
    });

    // Eve sorts Group B in the opposite order: Œufs -> Yaourt soja.
    const yogurtB1 = await eve.as.mutation(api.items.add, {
      groupId: groupB,
      text: "Yaourt soja",
    });
    const eggsB1 = await eve.as.mutation(api.items.add, {
      groupId: groupB,
      text: "Œufs",
    });
    await eve.as.mutation(api.items.move, {
      itemId: eggsB1,
      beforeItemId: yogurtB1,
    });

    // Clear both lists.
    await ana.as.mutation(api.items.remove, { itemId: eggsA1 });
    await ana.as.mutation(api.items.remove, { itemId: yogurtA1 });
    await eve.as.mutation(api.items.remove, { itemId: eggsB1 });
    await eve.as.mutation(api.items.remove, { itemId: yogurtB1 });

    // Re-add in the opposite order in each group: each group keeps its own order.
    await ana.as.mutation(api.items.add, { groupId: groupA, text: "Œufs" });
    await ana.as.mutation(api.items.add, {
      groupId: groupA,
      text: "Yaourt soja",
    });
    await eve.as.mutation(api.items.add, {
      groupId: groupB,
      text: "Yaourt soja",
    });
    await eve.as.mutation(api.items.add, { groupId: groupB, text: "Œufs" });

    const listA = await ana.as.query(api.items.list, { groupId: groupA });
    const listB = await eve.as.query(api.items.list, { groupId: groupB });
    expect(listA.active.map((i) => i.text)).toEqual(["Yaourt soja", "Œufs"]);
    expect(listB.active.map((i) => i.text)).toEqual(["Œufs", "Yaourt soja"]);
  });

  describe("cleanup on group deletion", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    test("deletes remembered item orders when the group is deleted @ORD-001 @GRP-006", async () => {
      const t = setup();
      const ana = await createUser(t, "Ana");
      const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
      const eggs = await ana.as.mutation(api.items.add, {
        groupId,
        text: "Œufs",
      });
      await ana.as.mutation(api.items.add, { groupId, text: "Yaourt soja" });
      await ana.as.mutation(api.items.move, {
        itemId: eggs,
        beforeItemId: null,
      });

      await ana.as.mutation(api.groups.remove, { groupId });
      await t.finishAllScheduledFunctions(vi.runAllTimers);

      const leftovers = await t.run(async (ctx) =>
        ctx.db.query("itemOrders").collect(),
      );
      expect(leftovers).toEqual([]);
    });
  });
});
