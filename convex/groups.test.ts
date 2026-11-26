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
