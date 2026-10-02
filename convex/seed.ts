import { v } from "convex/values";
import { internal } from "./_generated/api";
import { env, internalAction, internalMutation } from "./_generated/server";
import { createAuth } from "./betterAuth/auth";

// Demo data for preview deployments, so every Vercel preview is usable
// right away. Accounts share a public password: never seed production.
export const DEMO_PASSWORD = "demo-password";
const DEMO_USERS = [
  { name: "Ana Demo", email: "ana@demo.example.com" },
  { name: "Bob Demo", email: "bob@demo.example.com" },
];
const DEMO_ITEMS = ["Lait", "Pain", "Café", "Piles AA"];

/**
 * Creates two verified demo accounts sharing a group and a list. Runs only
 * when SEED_DEMO_DATA=true, which auth:setup sets on preview deployments.
 * Safe to run again: it stops if the demo accounts already exist.
 */
export const preview = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (env.SEED_DEMO_DATA !== "true") {
      throw new Error("Refusing to seed: SEED_DEMO_DATA is not 'true'.");
    }
    const authContext = await createAuth(ctx).$context;
    const adapter = authContext.internalAdapter;
    if (await adapter.findUserByEmail(DEMO_USERS[0].email)) {
      return null;
    }
    const password = await authContext.password.hash(DEMO_PASSWORD);
    for (const demo of DEMO_USERS) {
      // Goes through Better Auth, so the users trigger and allowlist apply.
      const user = await adapter.createUser({ ...demo, emailVerified: true });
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
    await ctx.db.insert("memberships", {
      groupId,
      userId: owner._id,
      role: "owner",
    });
    for (const member of members) {
      await ctx.db.insert("memberships", {
        groupId,
        userId: member._id,
        role: "member",
      });
    }
    for (const text of DEMO_ITEMS) {
      await ctx.db.insert("items", {
        groupId,
        text,
        completed: false,
        createdBy: owner._id,
      });
    }
    return null;
  },
});
