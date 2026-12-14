import { v } from "convex/values";
import { internal } from "./_generated/api";
import { env, internalAction, internalMutation } from "./_generated/server";
import { createAuth } from "./betterAuth/auth";
import { DEMO_USERS } from "./lib/demo";
import { guessItemEmoji } from "./lib/itemEmoji";
import { insertMembership } from "./lib/memberColors";

// Demo data for preview deployments, so every Vercel preview is usable
// right away. The accounts share the DEMO_PASSWORD environment variable,
// kept out of the repository: never seed production.
const DEMO_ITEMS = ["Lait", "Café", "Piles AA"];
const DEMO_STORE_ITEMS: Array<{ store: string; items: Array<string> }> = [
  { store: "Boulangerie", items: ["Pain"] },
];

/**
 * Creates two verified demo accounts sharing a group and a list. Runs only
 * when SEED_DEMO_DATA=true and DEMO_PASSWORD is set, which auth:setup does on
 * preview deployments.
 * Safe to run again: it stops if the demo accounts already exist.
 */
export const preview = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (env.SEED_DEMO_DATA !== "true") {
      throw new Error("Refusing to seed: SEED_DEMO_DATA is not 'true'.");
    }
    const demoPassword = env.DEMO_PASSWORD?.trim();
    if (!demoPassword) {
      throw new Error("Refusing to seed: DEMO_PASSWORD is not set.");
    }
    const authContext = await createAuth(ctx).$context;
    const adapter = authContext.internalAdapter;
    if (await adapter.findUserByEmail(DEMO_USERS[0].email)) {
      return null;
    }
    const password = await authContext.password.hash(demoPassword);
    for (const demo of DEMO_USERS) {
      // Goes through Better Auth, so the users trigger and allowlist apply.
      const user = await adapter.createUser(
        { ...demo, emailVerified: true },
        { method: "email-password" },
      );
      await adapter.linkAccount({
        userId: user.id,
        providerId: "credential",
        accountId: user.id,
        password,
      });
    }
    await ctx.runMutation(internal.seed.createDemoGroup, {
      emails: DEMO_USERS.map((demo) => demo.email),
    });
    return null;
  },
});

export const createDemoGroup = internalMutation({
  args: { emails: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const users = [];
    for (const email of args.emails) {
      const user = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", email))
        .unique();
      if (!user) {
        throw new Error(`Demo user ${email} was not mirrored.`);
      }
      users.push(user);
    }
    const [owner, ...members] = users;
    const groupId = await ctx.db.insert("groups", {
      name: "Démo",
      createdBy: owner._id,
    });
    await insertMembership(ctx, {
      groupId,
      userId: owner._id,
      role: "owner",
    });
    for (const member of members) {
      await insertMembership(ctx, {
        groupId,
        userId: member._id,
        role: "member",
      });
    }
    let order = 0;
    for (const text of DEMO_ITEMS) {
      await ctx.db.insert("items", {
        groupId,
        text,
        completed: false,
        createdBy: owner._id,
        order: order++,
        emoji: guessItemEmoji(text),
      });
    }
    for (const [storeOrder, entry] of DEMO_STORE_ITEMS.entries()) {
      const storeId = await ctx.db.insert("stores", {
        groupId,
        name: entry.store,
        order: storeOrder,
        createdBy: owner._id,
      });
      for (const text of entry.items) {
        await ctx.db.insert("items", {
          groupId,
          text,
          completed: false,
          createdBy: owner._id,
          order: order++,
          emoji: guessItemEmoji(text),
          storeId,
        });
      }
    }
    return null;
  },
});
