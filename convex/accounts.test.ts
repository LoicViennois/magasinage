import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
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
        someone.as.mutation(api.signupInvitations.create, {}),
      ).rejects.toEqual(errorCode("FORBIDDEN"));
    }
  });

  test("let one person create an account, once, within 7 days @ACC-005", async () => {
    const t = setup();
    const admin = await createUser(t, "Admin", "admin");
    const { token } = await admin.as.mutation(api.signupInvitations.create, {});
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
    expect(
      await admin.as.query(api.signupInvitations.listPending, {
        now: Date.now(),
      }),
    ).toEqual([]);

    const second = await admin.as.mutation(api.signupInvitations.create, {});
    vi.advanceTimersByTime(8 * 24 * 60 * 60 * 1000);
    expect(await canSignUp(second.token)).toBe(false);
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
