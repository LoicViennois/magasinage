import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { env, internalAction, internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { createAuth } from "./betterAuth/auth";
import { DEMO_USERS } from "./lib/demo";
import {
  computeBalances,
  equalPercentages,
  splitAmountMinor,
} from "./lib/expenseMath";
import { guessItemEmoji } from "./lib/itemEmoji";
import { insertMembership } from "./lib/memberColors";
import { guessStoreEmoji, resolveExpenseEmoji } from "./lib/placeEmoji";

// Demo data for preview deployments, so every Vercel preview is usable
// right away. The accounts share the DEMO_PASSWORD environment variable,
// kept out of the repository: never seed production.
const DEMO_ITEMS = ["Lait", "Café", "Piles AA"];
const DEMO_STORE_ITEMS: Array<{ store: string; items: Array<string> }> = [
  { store: "Boulangerie", items: ["Pain"] },
];

// Equal-split expenses; `payer` is the index of the demo user who paid, and
// `ageMinutes` places the first one last in the history.
const DEMO_EXPENSES = [
  { label: "Boulangerie", amountMinor: 1200, payer: 0, ageMinutes: 1 },
  { label: "Courses", amountMinor: 6000, payer: 1, ageMinutes: 0 },
];

/**
 * Inserts the demo expenses with the totals and balances that expenses.add
 * keeps up to date.
 */
async function insertDemoExpenses(
  ctx: MutationCtx,
  groupId: Id<"groups">,
  users: ReadonlyArray<Doc<"users">>,
) {
  const memberIds = users.map((user) => user._id);
  const percentages = equalPercentages(memberIds.length);
  // The emoji expenses.add gives them: the one of the store they are named
  // after (the bakery), or the one of their label.
  const stores = await ctx.db
    .query("stores")
    .withIndex("by_groupId_and_order", (q) => q.eq("groupId", groupId))
    .take(50);
  const now = Date.now();
  const entries = DEMO_EXPENSES.map((expense) => {
    const parts = splitAmountMinor(
      expense.amountMinor,
      Array<number>(memberIds.length).fill(1),
    );
    return {
      ...expense,
      paidBy: users[expense.payer]._id,
      splits: memberIds.map((userId, i) => ({
        userId,
        amountMinor: parts[i],
        percentage: percentages[i],
      })),
    };
  });
  for (const entry of entries) {
    await ctx.db.insert("expenses", {
      groupId,
      kind: "expense",
      label: entry.label,
      emoji: resolveExpenseEmoji(entry.label, stores),
      amountMinor: entry.amountMinor,
      paidBy: entry.paidBy,
      splitMode: "equal",
      splits: entry.splits,
      paidAt: now - entry.ageMinutes * 60_000,
      createdBy: entry.paidBy,
    });
  }
  await ctx.db.insert("expenseTotals", {
    groupId,
    totalExpensesMinor: entries.reduce((sum, e) => sum + e.amountMinor, 0),
    entryCount: entries.length,
  });
  const balances = computeBalances(memberIds, entries);
  for (const userId of memberIds) {
    await ctx.db.insert("expenseBalances", {
      groupId,
      userId,
      balanceMinor: balances[userId],
    });
  }
}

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
      // Previews seeded before the demo expenses existed get them now.
      await ctx.runMutation(internal.seed.addDemoExpenses, {
        emails: DEMO_USERS.map((demo) => demo.email),
      });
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
    const users: Array<Doc<"users">> = [];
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
        emoji: guessStoreEmoji(entry.store),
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
    await insertDemoExpenses(ctx, groupId, users);
    return null;
  },
});

/**
 * Adds the demo expenses to the demo group of a preview seeded before they
 * existed. Does nothing once the group has an expense.
 */
export const addDemoExpenses = internalMutation({
  args: { emails: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const users: Array<Doc<"users">> = [];
    for (const email of args.emails) {
      const user = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", email))
        .unique();
      if (!user) {
        return null;
      }
      users.push(user);
    }
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_userId", (q) => q.eq("userId", users[0]._id))
      .take(20);
    for (const membership of memberships) {
      const group = await ctx.db.get("groups", membership.groupId);
      if (group?.name !== "Démo" || group.createdBy !== users[0]._id) {
        continue;
      }
      const existing = await ctx.db
        .query("expenses")
        .withIndex("by_groupId_and_paidAt", (q) => q.eq("groupId", group._id))
        .first();
      if (!existing) {
        await insertDemoExpenses(ctx, group._id, users);
      }
      return null;
    }
    return null;
  },
});
