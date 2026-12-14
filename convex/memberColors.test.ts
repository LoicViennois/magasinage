import { beforeEach, describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { TestConvex } from "./test.setup";
import { createUser, setup } from "./test.setup";

const COLORS = 10;

const tokens = new Map<string, string>();

async function join(
  t: TestConvex,
  groupId: Id<"groups">,
  owner: Awaited<ReturnType<typeof createUser>>,
  name: string,
  kind: "user" | "guest" = "user",
) {
  const person = await createUser(t, name, kind);
  // One link serves everyone, and creating links is rate limited.
  let token = tokens.get(groupId);
  if (!token) {
    token = (await owner.as.mutation(api.invitations.create, { groupId }))
      .token;
    tokens.set(groupId, token);
  }
  await person.as.mutation(api.invitations.accept, { token });
  return person;
}

async function colorsOf(
  viewer: Awaited<ReturnType<typeof createUser>>,
  groupId: Id<"groups">,
) {
  const group = await viewer.as.query(api.groups.get, { groupId });
  return new Map(group.members.map((member) => [member.userId, member.color]));
}

describe("member colors", () => {
  beforeEach(() => tokens.clear());

  test("every member gets a different color when joining, guests included @GRP-010", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const bob = await join(t, groupId, ana, "Bob");
    const guest = await join(t, groupId, ana, "Cleo", "guest");
    const dan = await join(t, groupId, ana, "Dan");

    const colors = await colorsOf(ana, groupId);
    expect(colors.size).toBe(4);
    for (const person of [ana, bob, guest, dan]) {
      const color = colors.get(person.userId);
      expect(color).toBeGreaterThanOrEqual(0);
      expect(color).toBeLessThan(COLORS);
    }
    expect(new Set(colors.values()).size).toBe(4);
  });

  test("a color stays the same when other members leave @GRP-010", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const bob = await join(t, groupId, ana, "Bob");
    const cleo = await join(t, groupId, ana, "Cleo");
    const dan = await join(t, groupId, ana, "Dan");
    const before = await colorsOf(ana, groupId);

    await ana.as.mutation(api.groups.removeMember, {
      groupId,
      userId: bob.userId,
    });
    await cleo.as.mutation(api.groups.leave, { groupId });
    const eve = await join(t, groupId, ana, "Eve");
    const after = await colorsOf(ana, groupId);

    expect(after.get(ana.userId)).toBe(before.get(ana.userId));
    expect(after.get(dan.userId)).toBe(before.get(dan.userId));
    expect(new Set(after.values()).size).toBe(3);
    expect(after.has(eve.userId)).toBe(true);
  });

  test("members from before colors existed get distinct colors, once @GRP-010", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const cleo = await createUser(t, "Cleo");
    const groupId = await t.run(async (ctx) => {
      const id = await ctx.db.insert("groups", {
        name: "Old",
        createdBy: ana.userId,
      });
      await ctx.db.insert("memberships", {
        groupId: id,
        userId: ana.userId,
        role: "owner",
      });
      await ctx.db.insert("memberships", {
        groupId: id,
        userId: bob.userId,
        role: "member",
      });
      await ctx.db.insert("memberships", {
        groupId: id,
        userId: cleo.userId,
        role: "member",
      });
      return id;
    });

    await bob.as.mutation(api.groups.ensureMemberColors, { groupId });
    const first = await colorsOf(cleo, groupId);
    expect(first.size).toBe(3);
    expect([...first.values()].every((color) => color !== undefined)).toBe(
      true,
    );
    expect(new Set(first.values()).size).toBe(3);

    await cleo.as.mutation(api.groups.ensureMemberColors, { groupId });
    expect(await colorsOf(cleo, groupId)).toEqual(first);
  });

  test("only members can complete the colors of a group @GRP-002", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const eve = await createUser(t, "Eve");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    await expect(
      eve.as.mutation(api.groups.ensureMemberColors, { groupId }),
    ).rejects.toEqual(
      expect.objectContaining({
        data: expect.objectContaining({ code: "NOT_FOUND" }),
      }),
    );
  });

  test("a person keeps their color in another group when it is free @GRP-011", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const first = await ana.as.mutation(api.groups.create, { name: "One" });
    const color = (await colorsOf(ana, first)).get(ana.userId);

    const second = await bob.as.mutation(api.groups.create, { name: "Two" });
    const { token } = await bob.as.mutation(api.invitations.create, {
      groupId: second,
    });
    await ana.as.mutation(api.invitations.accept, { token });
    // Bob might have the color Ana had: make sure it is free in a third one.
    const third = await ana.as.mutation(api.groups.create, { name: "Three" });
    const invited = await join(t, third, ana, "Cleo");
    const thirdColors = await colorsOf(ana, third);

    expect(thirdColors.get(ana.userId)).toBe(color);
    expect(thirdColors.get(invited.userId)).not.toBe(color);
  });

  test("a taken color gives way to a free one @GRP-011", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const bob = await createUser(t, "Bob");
    const first = await ana.as.mutation(api.groups.create, { name: "One" });
    const anaColor = (await colorsOf(ana, first)).get(ana.userId);

    // Bob already uses Ana's color in his group.
    const second = await t.run(async (ctx) => {
      const id = await ctx.db.insert("groups", {
        name: "Two",
        createdBy: bob.userId,
      });
      await ctx.db.insert("memberships", {
        groupId: id,
        userId: bob.userId,
        role: "owner",
        color: anaColor,
      });
      return id;
    });
    const { token } = await bob.as.mutation(api.invitations.create, {
      groupId: second,
    });
    await ana.as.mutation(api.invitations.accept, { token });

    const colors = await colorsOf(bob, second);
    expect(colors.get(bob.userId)).toBe(anaColor);
    expect(colors.get(ana.userId)).not.toBe(anaColor);
    expect(new Set(colors.values()).size).toBe(2);
  });

  test("beyond ten members, colors are shared evenly @GRP-012", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    for (let i = 1; i < 14; i++) {
      await join(t, groupId, ana, `Member${i}`);
    }

    const colors = [...(await colorsOf(ana, groupId)).values()];
    expect(colors).toHaveLength(14);
    const uses = new Map<number | undefined, number>();
    for (const color of colors) {
      uses.set(color, (uses.get(color) ?? 0) + 1);
    }
    expect(uses.size).toBe(COLORS);
    expect(Math.max(...uses.values())).toBe(2);
    expect(Math.min(...uses.values())).toBe(1);
  });

  test("members see everyone's color @GRP-013", async () => {
    const t = setup();
    const ana = await createUser(t, "Ana");
    const groupId = await ana.as.mutation(api.groups.create, { name: "G" });
    const bob = await join(t, groupId, ana, "Bob");

    const seenByBob = await colorsOf(bob, groupId);
    const seenByAna = await colorsOf(ana, groupId);
    expect(seenByBob.get(ana.userId)).toBeTypeOf("number");
    expect(seenByBob.get(bob.userId)).toBeTypeOf("number");
    expect(seenByBob).toEqual(seenByAna);
  });
});
