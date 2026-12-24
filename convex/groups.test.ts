import {
  afterEach,
  beforeEach,
  describe,
  expect,
  inject,
  test,
  vi,
} from "vitest";
import { api } from "./_generated/api";
import { createUser, setup } from "./test.setup";

const errorCode = (code: string) =>
  expect.objectContaining({ data: expect.objectContaining({ code }) });

describe("authentication", () => {
  test("anonymous callers are rejected @ACC-007", async () => {
    const t = setup();
    await expect(t.query(api.groups.list, {})).rejects.toThrow();
    await expect(
      t.mutation(api.groups.create, { name: "Nope" }),
    ).rejects.toEqual(errorCode("UNAUTHENTICATED"));
  });
});

describe("groups", () => {
  test("the creator becomes owner and sees the group @GRP-001 @GRP-005", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, {
      name: "  Famille  ",
    });
    const group = await ana.as.query(api.groups.get, { groupId });
    expect(group.name).toBe("Famille");
    expect(group.myRole).toBe("owner");
    expect(await ana.as.query(api.groups.list, {})).toHaveLength(1);
  });

  test("non-members cannot read or write a group @GRP-002", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const eve = await createUser(t, "Eve");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });

    await expect(eve.as.query(api.groups.get, { groupId })).rejects.toEqual(
      errorCode("NOT_FOUND"),
    );
    await expect(eve.as.query(api.items.list, { groupId })).rejects.toEqual(
      errorCode("NOT_FOUND"),
    );
    await expect(
      eve.as.mutation(api.items.add, { groupId, text: "Spam" }),
    ).rejects.toEqual(errorCode("NOT_FOUND"));
    await expect(
      eve.as.mutation(api.invitations.create, { groupId }),
    ).rejects.toEqual(errorCode("NOT_FOUND"));
  });

  test("members cannot manage other members @GRP-003", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await bob.as.mutation(api.invitations.accept, { token });

    await expect(
      bob.as.mutation(api.groups.removeMember, {
        groupId,
        userId: ana.userId,
      }),
    ).rejects.toEqual(errorCode("FORBIDDEN"));
    await expect(
      bob.as.mutation(api.groups.remove, { groupId }),
    ).rejects.toEqual(errorCode("FORBIDDEN"));
  });

  test("the last owner cannot leave @GRP-004", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    await expect(
      ana.as.mutation(api.groups.leave, { groupId }),
    ).rejects.toEqual(errorCode("CONFLICT"));
  });

  test("validates names @GRP-005", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    await expect(
      ana.as.mutation(api.groups.create, { name: "   " }),
    ).rejects.toEqual(errorCode("INVALID_ARGUMENT"));
  });

  test("only owners can rename a group @GRP-008", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await bob.as.mutation(api.invitations.accept, { token });

    await ana.as.mutation(api.groups.rename, { groupId, name: " Chalet " });
    expect((await bob.as.query(api.groups.get, { groupId })).name).toBe(
      "Chalet",
    );
    await expect(
      bob.as.mutation(api.groups.rename, { groupId, name: "Mine" }),
    ).rejects.toEqual(errorCode("FORBIDDEN"));
    await expect(
      ana.as.mutation(api.groups.rename, { groupId, name: "  " }),
    ).rejects.toEqual(errorCode("INVALID_ARGUMENT"));
  });

  test("members never receive the email of other members @GRP-009", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await bob.as.mutation(api.invitations.accept, { token });

    for (const caller of [ana, bob]) {
      const group = await caller.as.query(api.groups.get, { groupId });
      expect(group.members).toHaveLength(2);
      for (const member of group.members) {
        expect(member).not.toHaveProperty("email");
      }
      expect(JSON.stringify(group)).not.toContain("@example.com");
    }
  });
});

describe("invitations", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("an invite link adds the user as member, once @INV-001", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });

    const preview = await bob.as.query(api.invitations.preview, {
      token,
      now: Date.now(),
    });
    expect(preview).toMatchObject({ status: "valid", alreadyMember: false });

    await bob.as.mutation(api.invitations.accept, { token });
    await bob.as.mutation(api.invitations.accept, { token });
    const group = await bob.as.query(api.groups.get, { groupId });
    expect(group.members).toHaveLength(2);
    expect(group.myRole).toBe("member");
  });

  test("a member can revoke an invite link @INV-004", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const carol = await createUser(t, "Carol");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await bob.as.mutation(api.invitations.accept, { token });
    const [invitation] = await bob.as.query(api.invitations.listForGroup, {
      groupId,
      now: Date.now(),
    });

    await bob.as.mutation(api.invitations.revoke, {
      invitationId: invitation._id,
    });
    await expect(
      carol.as.mutation(api.invitations.accept, { token }),
    ).rejects.toEqual(errorCode("NOT_FOUND"));
  });

  test("a guest cannot revoke an invite link @INV-004 @ACC-006", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const gus = await createUser(t, "Gus", "guest");
    const carol = await createUser(t, "Carol");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await gus.as.mutation(api.invitations.accept, { token });
    const [invitation] = await ana.as.query(api.invitations.listForGroup, {
      groupId,
      now: Date.now(),
    });

    await expect(
      gus.as.mutation(api.invitations.revoke, {
        invitationId: invitation._id,
      }),
    ).rejects.toEqual(errorCode("ACCOUNT_REQUIRED"));
    await carol.as.mutation(api.invitations.accept, { token });
  });

  test("a regular member with an account can create an invite link @INV-005", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const carol = await createUser(t, "Carol");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token: firstToken } = await ana.as.mutation(
      api.invitations.create,
      { groupId },
    );
    await bob.as.mutation(api.invitations.accept, { token: firstToken });

    const { token: bobToken } = await bob.as.mutation(api.invitations.create, {
      groupId,
    });
    await carol.as.mutation(api.invitations.accept, { token: bobToken });

    const group = await carol.as.query(api.groups.get, { groupId });
    expect(group.myRole).toBe("member");
    expect(group.members).toHaveLength(3);
  });

  test("a group has one running invite link, shared by its members @INV-007", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const first = await ana.as.mutation(api.invitations.create, { groupId });
    await bob.as.mutation(api.invitations.accept, { token: first.token });

    vi.advanceTimersByTime(60 * 60 * 1000);
    const again = await bob.as.mutation(api.invitations.create, { groupId });
    expect(again).toEqual(first);
    expect(
      await ana.as.query(api.invitations.listForGroup, {
        groupId,
        now: Date.now(),
      }),
    ).toHaveLength(1);

    const [running] = await ana.as.query(api.invitations.listForGroup, {
      groupId,
      now: Date.now(),
    });
    await ana.as.mutation(api.invitations.revoke, {
      invitationId: running._id,
    });
    const afterRevoke = await bob.as.mutation(api.invitations.create, {
      groupId,
    });
    expect(afterRevoke.token).not.toBe(first.token);

    vi.advanceTimersByTime(8 * 24 * 60 * 60 * 1000);
    const afterExpiry = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    expect(afterExpiry.token).not.toBe(afterRevoke.token);
  });

  // One test per row of the table in specs/04-invitations.md (INV-002).
  const expiryCases = inject("specTables")["INV-002"].map((row) => ({
    link: row["Lien"],
    days: Number(row["Âge (jours)"]),
    expected: row["Résultat"],
  }));
  test.for(expiryCases)(
    "link $link, $days days old: $expected @INV-002",
    async ({ link, days, expected }) => {
      const t = setup();
      const ana = await createUser(t, "Ana");
      const bob = await createUser(t, "Bob");
      const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
      const { token } = await ana.as.mutation(api.invitations.create, {
        groupId,
      });
      if (link !== "valide" && link !== "inventé") {
        throw new Error(`Unknown link kind in specs: ${link}`);
      }

      vi.advanceTimersByTime(days * 24 * 60 * 60 * 1000);
      const accept = bob.as.mutation(api.invitations.accept, {
        token: link === "valide" ? token : "guess",
      });
      if (expected === "membre") {
        await accept;
        const group = await bob.as.query(api.groups.get, { groupId });
        expect(group.myRole).toBe("member");
      } else {
        await expect(accept).rejects.toEqual(errorCode(expected));
      }
    },
  );
});

describe("items", () => {
  test("members share the list and changes are visible to all @ITM-001 @ITM-002", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await bob.as.mutation(api.invitations.accept, { token });

    const itemId = await bob.as.mutation(api.items.add, {
      groupId,
      text: "Lait",
    });
    await ana.as.mutation(api.items.setCompleted, {
      itemId,
      completed: true,
    });
    const list = await bob.as.query(api.items.list, { groupId });
    expect(list.active).toHaveLength(0);
    expect(list.completed).toMatchObject([{ text: "Lait" }]);

    await bob.as.mutation(api.items.clearCompleted, { groupId });
    expect((await ana.as.query(api.items.list, { groupId })).completed).toEqual(
      [],
    );
  });

  test("members share one order of the items to do @ITM-004", async () => {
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
    const lait = await add("Lait");
    const pain = await add("Pain");
    const oeufs = await add("Oeufs");
    const texts = async () =>
      (await ana.as.query(api.items.list, { groupId })).active.map(
        (i) => i.text,
      );
    expect(await texts()).toEqual(["Lait", "Pain", "Oeufs"]);

    // Bob moves "Oeufs" before "Lait", then "Lait" to the end.
    await bob.as.mutation(api.items.move, {
      itemId: oeufs,
      beforeItemId: lait,
    });
    expect(await texts()).toEqual(["Oeufs", "Lait", "Pain"]);
    await bob.as.mutation(api.items.move, { itemId: lait, beforeItemId: null });
    expect(await texts()).toEqual(["Oeufs", "Pain", "Lait"]);

    // A new item goes to the end; an unchecked item takes its place back.
    await bob.as.mutation(api.items.setCompleted, {
      itemId: pain,
      completed: true,
    });
    await add("Café");
    expect(await texts()).toEqual(["Oeufs", "Lait", "Café"]);
    await bob.as.mutation(api.items.setCompleted, {
      itemId: pain,
      completed: false,
    });
    expect(await texts()).toEqual(["Oeufs", "Pain", "Lait", "Café"]);

    // A done item does not move, nor does anything else move before it.
    await bob.as.mutation(api.items.setCompleted, {
      itemId: pain,
      completed: true,
    });
    await expect(
      bob.as.mutation(api.items.move, { itemId: pain, beforeItemId: null }),
    ).rejects.toEqual(errorCode("CONFLICT"));
    await expect(
      bob.as.mutation(api.items.move, { itemId: lait, beforeItemId: pain }),
    ).rejects.toEqual(errorCode("CONFLICT"));
    expect(await texts()).toEqual(["Oeufs", "Lait", "Café"]);
  });

  test("items without a saved place keep their order when one moves @ITM-004", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    // Items created before the order existed have no place saved.
    const [a, , c] = await t.run(async (ctx) => {
      const ids = [];
      for (const text of ["A", "B", "C"]) {
        ids.push(
          await ctx.db.insert("items", {
            groupId,
            text,
            completed: false,
            createdBy: ana.userId,
          }),
        );
      }
      return ids;
    });
    await ana.as.mutation(api.items.add, { groupId, text: "D" });
    await ana.as.mutation(api.items.move, { itemId: c, beforeItemId: a });
    const list = await ana.as.query(api.items.list, { groupId });
    expect(list.active.map((i) => i.text)).toEqual(["C", "A", "B", "D"]);
  });

  test("only members can move an item @ITM-004", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const eve = await createUser(t, "Eve");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const lait = await ana.as.mutation(api.items.add, { groupId, text: "L" });
    const otherGroup = await eve.as.mutation(api.groups.create, { name: "E" });
    const spam = await eve.as.mutation(api.items.add, {
      groupId: otherGroup,
      text: "S",
    });

    await expect(
      eve.as.mutation(api.items.move, { itemId: lait, beforeItemId: null }),
    ).rejects.toEqual(errorCode("NOT_FOUND"));
    // An item of another group cannot serve as a landmark either.
    await expect(
      eve.as.mutation(api.items.move, { itemId: spam, beforeItemId: lait }),
    ).rejects.toEqual(errorCode("NOT_FOUND"));
  });

  test("a removed member loses access immediately @GRP-007", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const { token } = await ana.as.mutation(api.invitations.create, {
      groupId,
    });
    await bob.as.mutation(api.invitations.accept, { token });
    const itemId = await ana.as.mutation(api.items.add, {
      groupId,
      text: "Pain",
    });

    await ana.as.mutation(api.groups.removeMember, {
      groupId,
      userId: bob.userId,
    });
    await expect(bob.as.mutation(api.items.remove, { itemId })).rejects.toEqual(
      errorCode("NOT_FOUND"),
    );
  });

  test("a list holds at most 500 items to do @ITM-003", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    await t.run(async (ctx) => {
      for (let i = 0; i < 499; i++) {
        await ctx.db.insert("items", {
          groupId,
          text: `Item ${i}`,
          completed: false,
          createdBy: ana.userId,
        });
      }
    });

    await ana.as.mutation(api.items.add, { groupId, text: "Le 500e" });
    await expect(
      ana.as.mutation(api.items.add, { groupId, text: "Le 501e" }),
    ).rejects.toEqual(errorCode("CONFLICT"));
  });

  describe("done items order", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    test("done items are ordered by done datetime, last checked on top @ITM-005", async () => {
      vi.setSystemTime(new Date("2026-12-18T10:00:00Z"));
      const t = setup();
      const ana = await createUser(t, "Ana");
      const bob = await createUser(t, "Bob");
      const eve = await createUser(t, "Eve");
      const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
      const { token } = await ana.as.mutation(api.invitations.create, {
        groupId,
      });
      await bob.as.mutation(api.invitations.accept, { token });

      const lait = await ana.as.mutation(api.items.add, {
        groupId,
        text: "Lait",
      });
      const pain = await ana.as.mutation(api.items.add, {
        groupId,
        text: "Pain",
      });
      const oeufs = await ana.as.mutation(api.items.add, {
        groupId,
        text: "Œufs",
      });

      await expect(
        eve.as.mutation(api.items.setCompleted, {
          itemId: lait,
          completed: true,
        }),
      ).rejects.toEqual(errorCode("NOT_FOUND"));

      vi.advanceTimersByTime(1000);
      await bob.as.mutation(api.items.setCompleted, {
        itemId: oeufs,
        completed: true,
      });
      vi.advanceTimersByTime(1000);
      await ana.as.mutation(api.items.setCompleted, {
        itemId: lait,
        completed: true,
      });
      vi.advanceTimersByTime(1000);
      await bob.as.mutation(api.items.setCompleted, {
        itemId: pain,
        completed: true,
      });

      const anaList = await ana.as.query(api.items.list, { groupId });
      const bobList = await bob.as.query(api.items.list, { groupId });
      expect(anaList.completed.map((i) => i.text)).toEqual([
        "Pain",
        "Lait",
        "Œufs",
      ]);
      expect(bobList.completed.map((i) => i.text)).toEqual([
        "Pain",
        "Lait",
        "Œufs",
      ]);
      expect(anaList.completed[0].completedAt).toBeGreaterThan(
        anaList.completed[1].completedAt!,
      );
      expect(anaList.completed[1].completedAt).toBeGreaterThan(
        anaList.completed[2].completedAt!,
      );

      // Unchecking clears completedAt; re-checking puts the item on top.
      await bob.as.mutation(api.items.setCompleted, {
        itemId: oeufs,
        completed: false,
      });
      const afterUncheck = await ana.as.query(api.items.list, { groupId });
      expect(afterUncheck.active.map((i) => i.text)).toEqual(["Œufs"]);
      expect(afterUncheck.active[0].completedAt).toBeUndefined();
      expect(afterUncheck.completed.map((i) => i.text)).toEqual([
        "Pain",
        "Lait",
      ]);

      vi.advanceTimersByTime(1000);
      await bob.as.mutation(api.items.setCompleted, {
        itemId: oeufs,
        completed: true,
      });
      const afterRecheck = await ana.as.query(api.items.list, { groupId });
      expect(afterRecheck.completed.map((i) => i.text)).toEqual([
        "Œufs",
        "Pain",
        "Lait",
      ]);

      // Setting completed: true on an already-done item is idempotent.
      const painCompletedAt = afterRecheck.completed.find(
        (i) => i._id === pain,
      )?.completedAt;
      vi.advanceTimersByTime(1000);
      await ana.as.mutation(api.items.setCompleted, {
        itemId: pain,
        completed: true,
      });
      const afterIdempotent = await ana.as.query(api.items.list, { groupId });
      expect(afterIdempotent.completed.map((i) => i.text)).toEqual([
        "Œufs",
        "Pain",
        "Lait",
      ]);
      expect(
        afterIdempotent.completed.find((i) => i._id === pain)?.completedAt,
      ).toBe(painCompletedAt);
    });

    test("done items checked within the same millisecond still keep last checked on top @ITM-005", async () => {
      vi.setSystemTime(new Date("2026-12-18T10:00:00Z"));
      const t = setup();
      const ana = await createUser(t, "Ana");
      const groupId = await ana.as.mutation(api.groups.create, { name: "G" });

      const lait = await ana.as.mutation(api.items.add, {
        groupId,
        text: "Lait",
      });
      const pain = await ana.as.mutation(api.items.add, {
        groupId,
        text: "Pain",
      });
      const oeufs = await ana.as.mutation(api.items.add, {
        groupId,
        text: "Œufs",
      });

      await ana.as.mutation(api.items.setCompleted, {
        itemId: oeufs,
        completed: true,
      });
      await ana.as.mutation(api.items.setCompleted, {
        itemId: lait,
        completed: true,
      });
      await ana.as.mutation(api.items.setCompleted, {
        itemId: pain,
        completed: true,
      });

      const list = await ana.as.query(api.items.list, { groupId });
      expect(list.completed.map((i) => i.text)).toEqual([
        "Pain",
        "Lait",
        "Œufs",
      ]);
    });

    test("legacy done items without a done datetime appear after newly checked items @ITM-005", async () => {
      vi.setSystemTime(new Date("2026-12-18T10:00:00Z"));
      const t = setup();
      const ana = await createUser(t, "Ana");
      const groupId = await ana.as.mutation(api.groups.create, { name: "G" });

      await t.run(async (ctx) => {
        await ctx.db.insert("items", {
          groupId,
          text: "Ancien 1",
          completed: true,
          createdBy: ana.userId,
          order: 10,
        });
        await ctx.db.insert("items", {
          groupId,
          text: "Ancien 2",
          completed: true,
          createdBy: ana.userId,
          order: 20,
        });
      });

      const lait = await ana.as.mutation(api.items.add, {
        groupId,
        text: "Lait",
      });
      await ana.as.mutation(api.items.setCompleted, {
        itemId: lait,
        completed: true,
      });

      const list = await ana.as.query(api.items.list, { groupId });
      expect(list.completed.map((i) => i.text)).toEqual([
        "Lait",
        "Ancien 2",
        "Ancien 1",
      ]);
    });
  });
});

describe("group deletion", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("deletes memberships, invitations and items in the background @GRP-006", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    await ana.as.mutation(api.invitations.create, { groupId });
    await ana.as.mutation(api.items.add, { groupId, text: "Lait" });

    await ana.as.mutation(api.groups.remove, { groupId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const leftovers = await t.run(async (ctx) => ({
      memberships: await ctx.db.query("memberships").collect(),
      invitations: await ctx.db.query("invitations").collect(),
      items: await ctx.db.query("items").collect(),
    }));
    expect(leftovers).toEqual({ memberships: [], invitations: [], items: [] });
  });
});
