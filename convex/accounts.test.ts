import {
  afterEach,
  beforeEach,
  describe,
  expect,
  inject,
  test,
  vi,
} from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { createProfile } from "./lib/profiles";
import { createUser, setup } from "./test.setup";

const errorCode = (code: string) =>
  expect.objectContaining({ data: expect.objectContaining({ code }) });

async function joinAsGuest(
  t: ReturnType<typeof setup>,
  owner: Awaited<ReturnType<typeof createUser>>,
  name: string,
) {
  const groupId = await owner.as.mutation(api.groups.create, { name: "G" });
  const { token } = await owner.as.mutation(api.invitations.create, {
    groupId,
  });
  const guest = await createUser(t, name, "guest");
  await guest.as.mutation(api.invitations.accept, { token });
  return { groupId, guest };
}

function listLinks(someone: Awaited<ReturnType<typeof createUser>>) {
  return someone.as.query(api.signupInvitations.list, {
    now: Date.now(),
    paginationOpts: { numItems: 20, cursor: null },
  });
}

describe("first launch", () => {
  test("the first account becomes admin, the next ones users @ACC-001", async () => {
    const t = setup();
    expect(await t.query(api.users.setupStatus, {})).toEqual({
      needsAdmin: true,
    });
    const kinds = await t.run(async (ctx) => {
      const guest = await createProfile(ctx, {
        authId: "g",
        name: "Guest",
        email: "temp@x.com",
        isAnonymous: true,
      });
      const first = await createProfile(ctx, {
        authId: "a",
        name: "Admin",
        email: "admin@example.com",
        isAnonymous: false,
      });
      const second = await createProfile(ctx, {
        authId: "b",
        name: "Bob",
        email: "bob@example.com",
        isAnonymous: false,
      });
      return Promise.all(
        [guest, first, second].map(
          async (id) => (await ctx.db.get("users", id))?.kind,
        ),
      );
    });
    expect(kinds).toEqual(["guest", "admin", "user"]);
    expect(await t.query(api.users.setupStatus, {})).toEqual({
      needsAdmin: false,
    });
  });
});

describe("sign-up gate", () => {
  test("anyone may create the first account @ACC-001", async () => {
    const t = setup();
    expect(
      await t.query(internal.users.canCreateAccount, {
        email: "a@x.com",
        now: Date.now(),
      }),
    ).toBe(true);
  });

  test("afterwards, only guests who joined a group may @ACC-002 @ACC-003", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    expect(
      await t.query(internal.users.canCreateAccount, {
        email: "s@x.com",
        now: Date.now(),
      }),
    ).toBe(false);

    const stray = await createUser(t, "Stray", "guest");
    expect(
      await t.query(internal.users.canCreateAccount, {
        email: "s@x.com",
        guestAuthId: stray.authId,
        now: Date.now(),
      }),
    ).toBe(false);

    const { guest } = await joinAsGuest(t, admin, "Gus");
    expect(
      await t.query(internal.users.canCreateAccount, {
        email: "gus@x.com",
        guestAuthId: guest.authId,
        now: Date.now(),
      }),
    ).toBe(true);
  });
});

describe("guests", () => {
  test("can use a shared list but not create groups or invite @ACC-006", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const { groupId, guest } = await joinAsGuest(t, admin, "Gus");

    await guest.as.mutation(api.items.add, { groupId, text: "Lait" });
    await expect(
      guest.as.mutation(api.groups.create, { name: "Mine" }),
    ).rejects.toEqual(errorCode("ACCOUNT_REQUIRED"));
    await expect(
      guest.as.mutation(api.invitations.create, { groupId }),
    ).rejects.toEqual(errorCode("ACCOUNT_REQUIRED"));
    await expect(
      admin.as.mutation(api.groups.setRole, {
        groupId,
        userId: guest.userId,
        role: "owner",
      }),
    ).rejects.toEqual(errorCode("ACCOUNT_REQUIRED"));
  });

  test("keep their groups and items when they get an account @ACC-003", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const { groupId, guest } = await joinAsGuest(t, admin, "Gus");
    await guest.as.mutation(api.items.add, { groupId, text: "Pain" });
    const account = await createUser(t, "Gustave", "user");

    await t.mutation(internal.users.mergeGuest, {
      guestAuthId: guest.authId,
      accountAuthId: account.authId,
    });
    // Running it twice (sign-up then sign-in) is harmless.
    await t.mutation(internal.users.mergeGuest, {
      guestAuthId: guest.authId,
      accountAuthId: account.authId,
    });

    const groups = await account.as.query(api.groups.list, {});
    expect(groups).toMatchObject([{ _id: groupId, role: "member" }]);
    const items = await account.as.query(api.items.list, { groupId });
    expect(items.active).toMatchObject([
      { text: "Pain", createdBy: account.userId },
    ]);
    expect(await guest.as.query(api.groups.list, {})).toEqual([]);
  });
});

describe("guest expenses when the guest gets an account", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function setupSharedExpenses() {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const { groupId, guest } = await joinAsGuest(t, admin, "Gus");
    await admin.as.mutation(api.expenses.updateSettings, {
      groupId,
      currency: "EUR",
      splitMode: "percentage",
      defaultShares: [
        { userId: admin.userId, percentage: 70 },
        { userId: guest.userId, percentage: 30 },
      ],
    });
    await admin.as.mutation(api.expenses.add, {
      groupId,
      label: "Courses",
      amountMinor: 10_000,
    });
    await guest.as.mutation(api.expenses.add, {
      groupId,
      label: "Pain",
      amountMinor: 1000,
    });
    return { t, admin, guest, groupId };
  }

  async function merge(
    t: ReturnType<typeof setup>,
    guest: Awaited<ReturnType<typeof createUser>>,
    account: Awaited<ReturnType<typeof createUser>>,
  ) {
    await t.mutation(internal.users.mergeGuest, {
      guestAuthId: guest.authId,
      accountAuthId: account.authId,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  }

  async function read(
    who: Awaited<ReturnType<typeof createUser>>,
    groupId: Id<"groups">,
  ) {
    const overview = await who.as.query(api.expenses.overview, { groupId });
    const list = await who.as.query(api.expenses.list, {
      groupId,
      paginationOpts: { numItems: 50, cursor: null },
    });
    return { overview, entries: list.page };
  }

  test("the default split, expenses and balance follow the account @ACC-003", async () => {
    const { t, admin, guest, groupId } = await setupSharedExpenses();
    const account = await createUser(t, "Gustave", "user");

    await merge(t, guest, account);

    const { overview, entries } = await read(account, groupId);
    expect(overview.defaultShares).toEqual([
      { userId: admin.userId, percentage: 70 },
      { userId: account.userId, percentage: 30 },
    ]);
    expect(
      overview.balances.map((b) => [b.userId, b.balanceMinor]).sort(),
    ).toEqual(
      [
        [admin.userId, 2300],
        [account.userId, -2300],
      ].sort(),
    );
    expect(entries.map((e) => e.paidBy)).toEqual([
      account.userId,
      admin.userId,
    ]);
    for (const entry of entries) {
      expect(entry.splits.map((s) => s.userId)).toEqual([
        admin.userId,
        account.userId,
      ]);
    }
  });

  test("shares and balances add up when the account was already a member @ACC-003", async () => {
    const { t, admin, guest, groupId } = await setupSharedExpenses();
    const account = await createUser(t, "Gustave", "user");
    const { token } = await admin.as.mutation(api.invitations.create, {
      groupId,
    });
    await account.as.mutation(api.invitations.accept, { token });
    await admin.as.mutation(api.expenses.add, {
      groupId,
      label: "Fête",
      amountMinor: 9000,
      splitMode: "equal",
    });

    await merge(t, guest, account);

    const { overview, entries } = await read(account, groupId);
    expect(overview.balances).toHaveLength(2);
    expect(
      overview.balances.find((b) => b.userId === account.userId)?.balanceMinor,
    ).toBe(-2300 - 6000);
    expect(entries[0].splits).toEqual([
      expect.objectContaining({ userId: admin.userId, amountMinor: 3000 }),
      expect.objectContaining({ userId: account.userId, amountMinor: 6000 }),
    ]);
  });

  /** What `mergeGuest` used to do: only the membership followed. */
  async function upgradeAsBefore(
    t: ReturnType<typeof setup>,
    groupId: Id<"groups">,
    guest: Awaited<ReturnType<typeof createUser>>,
  ) {
    vi.advanceTimersByTime(60 * 60 * 1000);
    const account = await createUser(t, "Gustave", "user");
    await t.run(async (ctx) => {
      const membership = await ctx.db
        .query("memberships")
        .withIndex("by_groupId_and_userId", (q) =>
          q.eq("groupId", groupId).eq("userId", guest.userId),
        )
        .unique();
      await ctx.db.patch("memberships", membership!._id, {
        userId: account.userId,
      });
    });
    return account;
  }

  test("the repair lists an upgraded guest, then gives the account what was theirs", async () => {
    const { t, admin, guest, groupId } = await setupSharedExpenses();
    const account = await upgradeAsBefore(t, groupId, guest);

    const preview = await t.mutation(internal.guestMerge.repair, {});
    expect(preview).toMatchObject([
      {
        guest: { id: guest.userId },
        guestBalanceMinor: -2300,
        account: { id: account.userId },
        repaired: false,
      },
    ]);
    expect((await read(account, groupId)).overview.balances).toHaveLength(3);

    await t.mutation(internal.guestMerge.repair, { apply: true });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const { overview } = await read(account, groupId);
    expect(overview.defaultShares).toEqual([
      { userId: admin.userId, percentage: 70 },
      { userId: account.userId, percentage: 30 },
    ]);
    expect(overview.balances).toHaveLength(2);
    expect(await t.mutation(internal.guestMerge.repair, {})).toEqual([]);
  });

  test("the repair leaves a guest without a sure account to a named pair", async () => {
    const { t, admin, guest, groupId } = await setupSharedExpenses();
    await admin.as.mutation(api.groups.removeMember, {
      groupId,
      userId: guest.userId,
    });
    vi.advanceTimersByTime(60 * 60 * 1000);
    const account = await createUser(t, "Gustave", "user");
    const { token } = await admin.as.mutation(api.invitations.create, {
      groupId,
    });
    await account.as.mutation(api.invitations.accept, { token });

    expect(
      await t.mutation(internal.guestMerge.repair, { apply: true }),
    ).toMatchObject([{ account: null, repaired: false }]);

    const report = await t.mutation(internal.guestMerge.repair, {
      apply: true,
      pairs: [{ groupId, guestId: guest.userId, accountId: account.userId }],
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(report).toMatchObject([{ repaired: true }]);
    expect((await read(account, groupId)).overview.balances).toHaveLength(2);
  });
});

describe("sign-up links", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("only the admin can create them @ACC-004", async () => {
    const t = setup();
    await createUser(t, "Admin", "admin");
    const user = await createUser(t, "Bob", "user");
    const guest = await createUser(t, "Gus", "guest");
    for (const someone of [user, guest]) {
      await expect(
        someone.as.mutation(api.signupInvitations.create, { name: "Zoé" }),
      ).rejects.toEqual(errorCode("FORBIDDEN"));
    }
  });

  test("need a name of 1 to 80 characters @ACC-004", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    for (const name of ["", "   ", "x".repeat(81)]) {
      await expect(
        admin.as.mutation(api.signupInvitations.create, { name }),
      ).rejects.toEqual(errorCode("INVALID_ARGUMENT"));
    }
    await admin.as.mutation(api.signupInvitations.create, {
      name: "  Zoé  ",
    });
    const { page } = await listLinks(admin);
    expect(page).toMatchObject([{ name: "Zoé", status: "pending" }]);
  });

  test("let one person create an account, once, within 7 days @ACC-005", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const { token } = await admin.as.mutation(api.signupInvitations.create, {
      name: "Friend",
    });
    const canSignUp = (signupToken: string) =>
      t.query(internal.users.canCreateAccount, {
        email: "friend@x.com",
        signupToken,
        now: Date.now(),
      });

    expect(await canSignUp("forged")).toBe(false);
    expect(await canSignUp(token)).toBe(true);
    expect(
      await t.query(api.signupInvitations.preview, { token, now: Date.now() }),
    ).toEqual({ valid: true });

    const friend = await createUser(t, "Friend", "user");
    await t.mutation(internal.signupInvitations.consume, {
      token,
      authId: friend.authId,
    });
    expect(await canSignUp(token)).toBe(false);
    expect((await listLinks(admin)).page).toMatchObject([{ status: "used" }]);

    const second = await admin.as.mutation(api.signupInvitations.create, {
      name: "Second",
    });
    vi.advanceTimersByTime(8 * 24 * 60 * 60 * 1000);
    expect(await canSignUp(second.token)).toBe(false);
  });

  test("stay listed, newest first, once used or expired @ACC-013", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const expiring = await admin.as.mutation(api.signupInvitations.create, {
      name: "Max",
    });
    vi.advanceTimersByTime(8 * 24 * 60 * 60 * 1000);
    const used = await admin.as.mutation(api.signupInvitations.create, {
      name: "Zoé",
    });
    vi.advanceTimersByTime(60 * 1000);
    await admin.as.mutation(api.signupInvitations.create, { name: "Léa" });

    const zoe = await createUser(t, "Zoé Martin", "user");
    await t.mutation(internal.signupInvitations.consume, {
      token: used.token,
      authId: zoe.authId,
    });

    const { page } = await listLinks(admin);
    expect(page).toEqual([
      expect.objectContaining({ name: "Léa", status: "pending" }),
      expect.objectContaining({
        name: "Zoé",
        status: "used",
        usedByName: "Zoé Martin",
        usedAt: expect.any(Number),
      }),
      expect.objectContaining({
        name: "Max",
        status: "expired",
        expiresAt: expiring.expiresAt,
      }),
    ]);
    // Only pending links can be copied again.
    expect(
      page.map((link) => ("token" in link ? link.token : undefined)),
    ).toEqual([expect.any(String), undefined, undefined]);
  });

  test("can be revoked while pending, and deleted once used or expired @ACC-013", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    await admin.as.mutation(api.signupInvitations.create, { name: "Max" });
    vi.advanceTimersByTime(8 * 24 * 60 * 60 * 1000);
    const used = await admin.as.mutation(api.signupInvitations.create, {
      name: "Zoé",
    });
    const pending = await admin.as.mutation(api.signupInvitations.create, {
      name: "Léa",
    });
    const zoe = await createUser(t, "Zoé", "user");
    await t.mutation(internal.signupInvitations.consume, {
      token: used.token,
      authId: zoe.authId,
    });

    const [lea, zoeLink, max] = (await listLinks(admin)).page;
    await admin.as.mutation(api.signupInvitations.remove, {
      invitationId: lea._id,
    });
    expect(
      await t.query(api.signupInvitations.preview, {
        token: pending.token,
        now: Date.now(),
      }),
    ).toEqual({ valid: false });
    await admin.as.mutation(api.signupInvitations.remove, {
      invitationId: zoeLink._id,
    });
    await admin.as.mutation(api.signupInvitations.remove, {
      invitationId: max._id,
    });
    expect((await listLinks(admin)).page).toEqual([]);
  });

  test("can only be deleted by the admin who created them @ACC-013", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const user = await createUser(t, "Bob", "user");
    await admin.as.mutation(api.signupInvitations.create, { name: "Zoé" });
    const [link] = (await listLinks(admin)).page;
    await expect(
      user.as.mutation(api.signupInvitations.remove, {
        invitationId: link._id,
      }),
    ).rejects.toEqual(errorCode("FORBIDDEN"));
    expect((await listLinks(admin)).page).toHaveLength(1);
  });

  test("are only listed to the admin @ACC-013", async () => {
    const t = setup();
    await createUser(t, "Admin", "admin");
    const user = await createUser(t, "Bob", "user");
    await expect(listLinks(user)).rejects.toEqual(errorCode("FORBIDDEN"));
  });
});

describe("profile", () => {
  test("a signed-in user can change their name @ACC-010", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const groupId = await admin.as.mutation(api.groups.create, {
      name: "Maison",
    });

    await admin.as.mutation(api.users.updateName, { name: "  Loïc  " });

    expect(await admin.as.query(api.users.me, {})).toMatchObject({
      name: "Loïc",
    });
    const group = await admin.as.query(api.groups.get, { groupId });
    expect(group.members).toMatchObject([
      { userId: admin.userId, name: "Loïc" },
    ]);

    for (const bad of ["", "   ", "a".repeat(81)]) {
      await expect(
        admin.as.mutation(api.users.updateName, { name: bad }),
      ).rejects.toEqual(errorCode("INVALID_ARGUMENT"));
    }

    await expect(
      t.mutation(api.users.updateName, { name: "Anonyme" }),
    ).rejects.toEqual(errorCode("UNAUTHENTICATED"));
  });
});

describe("account list", () => {
  const paginationOpts = { numItems: 20, cursor: null };

  test("only the admin may list accounts @ACC-014", async () => {
    const t = setup();
    await createUser(t, "Admin", "admin");
    const bob = await createUser(t, "Bob", "user");
    const gus = await createUser(t, "Gus", "guest");
    for (const caller of [bob, gus]) {
      await expect(
        caller.as.query(api.users.listAccounts, { paginationOpts }),
      ).rejects.toEqual(errorCode("FORBIDDEN"));
    }
    await expect(
      t.query(api.users.listAccounts, { paginationOpts }),
    ).rejects.toEqual(errorCode("UNAUTHENTICATED"));
  });

  test("lists every account, newest first, by pages @ACC-014", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    await createUser(t, "Bob", "user");
    await createUser(t, "Gus", "guest");

    const first = await admin.as.query(api.users.listAccounts, {
      paginationOpts: { numItems: 2, cursor: null },
    });
    expect(first.page.map((a) => a.kind)).toEqual(["guest", "user"]);
    expect(first.isDone).toBe(false);
    const second = await admin.as.query(api.users.listAccounts, {
      paginationOpts: { numItems: 2, cursor: first.continueCursor },
    });
    expect(second.page.map((a) => a.kind)).toEqual(["admin"]);
  });

  const redactionCases = inject("specTables")["ACC-015"].map((row) => ({
    kind: row["Sorte"],
    email: row["E-mail"],
    redactedEmail: row["E-mail caviardé"],
  }));
  test.for(redactionCases)(
    "$kind <$email> is shown as <$redactedEmail> @ACC-015",
    async ({ kind, email, redactedEmail }) => {
      const t = setup();
      const admin = await createUser(t, "Admin", "admin");
      const kinds = { utilisateur: "user", invité: "guest" } as const;
      if (kind !== "utilisateur" && kind !== "invité") {
        throw new Error(`Unknown account kind in specs: ${kind}`);
      }
      await t.run(async (ctx) =>
        ctx.db.insert("users", {
          authId: "listed",
          name: "Zélie Quark",
          email,
          kind: kinds[kind],
        }),
      );
      const { page } = await admin.as.query(api.users.listAccounts, {
        paginationOpts,
      });
      expect(page[0]).toEqual({
        _id: expect.any(String),
        _creationTime: expect.any(Number),
        kind: kinds[kind],
        name: "Zélie Quark",
        email: redactedEmail === "—" ? null : redactedEmail,
      });
      // Nothing in the response gives the address away.
      expect(JSON.stringify(page[0])).not.toContain(email);
    },
  );
});

describe("account deletion", () => {
  type Person = Awaited<ReturnType<typeof createUser>>;

  async function join(
    owner: Person,
    groupId: Id<"groups">,
    ...people: Array<Person>
  ) {
    const { token } = await owner.as.mutation(api.invitations.create, {
      groupId,
    });
    for (const person of people) {
      await person.as.mutation(api.invitations.accept, { token });
    }
  }

  test("only the admin may delete an account, never their own @ACC-016", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const bob = await createUser(t, "Bob", "user");
    const gus = await createUser(t, "Gus", "guest");
    for (const caller of [bob, gus]) {
      await expect(
        caller.as.mutation(api.users.deleteAccount, { userId: admin.userId }),
      ).rejects.toEqual(errorCode("FORBIDDEN"));
    }
    await expect(
      bob.as.mutation(api.users.deleteAccount, { userId: gus.userId }),
    ).rejects.toEqual(errorCode("FORBIDDEN"));
    await expect(
      admin.as.mutation(api.users.deleteAccount, { userId: admin.userId }),
    ).rejects.toEqual(errorCode("INVALID_ARGUMENT"));
    expect(await gus.as.query(api.users.me)).not.toBeNull();
  });

  test("a deleted account loses access at once and leaves the list @ACC-016", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const zoe = await createUser(t, "Zoe", "user");
    const ana = await createUser(t, "Ana", "user");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    await join(ana, groupId, zoe);

    await admin.as.mutation(api.users.deleteAccount, { userId: zoe.userId });

    expect(await zoe.as.query(api.users.me)).toBeNull();
    await expect(zoe.as.query(api.groups.list, {})).rejects.toEqual(
      errorCode("UNAUTHENTICATED"),
    );
    const group = await ana.as.query(api.groups.get, { groupId });
    expect(group.members.map((m) => m.name)).toEqual(["Ana"]);
    const { page } = await admin.as.query(api.users.listAccounts, {
      paginationOpts: { numItems: 20, cursor: null },
    });
    expect(page.map((a) => a.name)).not.toContain("Zoe");
  });

  const groupCases = inject("specTables")["ACC-016"].map((row) => ({
    left: row["Ce qui reste dans le 👥 _groupe_"],
    outcome: row["Ce que devient le 👥 _groupe_"],
  }));
  test.for(groupCases)(
    "a group left with $left: $outcome @ACC-016",
    async ({ left, outcome }) => {
      const t = setup();
      const admin = await createUser(t, "Admin", "admin");
      const zoe = await createUser(t, "Zoe", "user");
      const gus = await createUser(t, "Gus", "guest");
      const ana = await createUser(t, "Ana", "user");
      const bob = await createUser(t, "Bob", "user");
      const names = new Map([
        [gus, "Gus"],
        [ana, "Ana"],
        [bob, "Bob"],
      ]);
      const groupId = await zoe.as.mutation(api.groups.create, { name: "G" });
      // Who stays, in the order they joined, and who should end up owner.
      let stays: Array<Person>;
      let owners: Array<string>;
      if (left.startsWith("au moins un 🔑")) {
        stays = [gus, ana, bob];
        await join(zoe, groupId, ...stays);
        await zoe.as.mutation(api.groups.setRole, {
          groupId,
          userId: bob.userId,
          role: "owner",
        });
        owners = ["Bob"];
      } else if (left.startsWith("aucun 🔑")) {
        stays = [gus, ana, bob];
        await join(zoe, groupId, ...stays);
        owners = ["Ana"];
      } else if (left.startsWith("seulement des 🎟️")) {
        stays = [gus];
        await join(zoe, groupId, ...stays);
        owners = [];
      } else if (left === "personne") {
        stays = [];
        owners = [];
      } else {
        throw new Error(`Unknown case in specs: ${left}`);
      }

      await admin.as.mutation(api.users.deleteAccount, { userId: zoe.userId });

      if (outcome.includes("supprimé")) {
        for (const person of stays) {
          await expect(
            person.as.query(api.groups.get, { groupId }),
          ).rejects.toEqual(errorCode("NOT_FOUND"));
        }
        expect(await t.run((ctx) => ctx.db.get("groups", groupId))).toBeNull();
      } else if (
        outcome === "rien ne change" ||
        outcome.includes("devient 🔑")
      ) {
        const group = await ana.as.query(api.groups.get, { groupId });
        expect(group.members.map((m) => m.name).sort()).toEqual(
          stays.map((person) => names.get(person)).sort(),
        );
        expect(
          group.members.filter((m) => m.role === "owner").map((m) => m.name),
        ).toEqual(owners);
      } else {
        throw new Error(`Unknown outcome in specs: ${outcome}`);
      }
    },
  );
});
