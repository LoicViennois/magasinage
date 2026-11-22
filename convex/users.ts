import { v } from "convex/values";
import {
  env,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { authedMutation, getUser } from "./lib/functions";
import { enforceRateLimit } from "./lib/rateLimit";
import { cleanText } from "./lib/validation";
import { getUsableSignupInvitation } from "./signupInvitations";
import {
  getProfileByAuthId,
  hasAccounts,
  mergeGuest as mergeGuestData,
  userKindValidator,
} from "./lib/profiles";

export const userValidator = v.object({
  _id: v.id("users"),
  _creationTime: v.number(),
  authId: v.string(),
  name: v.string(),
  email: v.string(),
  image: v.optional(v.string()),
  kind: userKindValidator,
});

/**
 * The signed-in user's profile, or null when signed out.
 */
export const me = query({
  args: {},
  returns: v.union(userValidator, v.null()),
  handler: async (ctx) => {
    return await getUser(ctx);
  },
});

/**
 * Updates the signed-in user's display name.
 */
export const updateName = authedMutation({
  args: { name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await enforceRateLimit(ctx, "write", ctx.user._id);
    const name = cleanText(args.name, "Name", { max: 80 });
    await ctx.db.patch("users", ctx.user._id, { name });
    return null;
  },
});

/**
 * Whether the app still needs its first (admin) account. Drives /setup.
 */
export const setupStatus = query({
  args: {},
  returns: v.object({ needsAdmin: v.boolean() }),
  handler: async (ctx) => {
    return { needsAdmin: !(await hasAccounts(ctx)) };
  },
});

/**
 * Sign-up gate used by Better Auth before creating a non-guest user.
 */
export const canCreateAccount = internalQuery({
  args: {
    email: v.string(),
    guestAuthId: v.optional(v.string()),
    signupToken: v.optional(v.string()),
    now: v.number(),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    // First launch: the first account becomes admin.
    if (!(await hasAccounts(ctx))) {
      return true;
    }
    // Demo accounts seeded on preview deployments.
    if (
      env.SEED_DEMO_DATA === "true" &&
      args.email.endsWith("@demo.example.com")
    ) {
      return true;
    }
    // Someone holding an unused sign-up link from the admin.
    if (
      args.signupToken &&
      (await getUsableSignupInvitation(ctx, args.signupToken, args.now))
    ) {
      return true;
    }
    // A guest who joined at least one group through an invite link.
    if (!args.guestAuthId) {
      return false;
    }
    const guest = await getProfileByAuthId(ctx, args.guestAuthId);
    if (!guest || guest.kind !== "guest") {
      return false;
    }
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_userId", (q) => q.eq("userId", guest._id))
      .first();
    return membership !== null;
  },
});

export const mergeGuest = internalMutation({
  args: { guestAuthId: v.string(), accountAuthId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const guest = await getProfileByAuthId(ctx, args.guestAuthId);
    const account = await getProfileByAuthId(ctx, args.accountAuthId);
    if (
      guest &&
      account &&
      guest.kind === "guest" &&
      guest._id !== account._id
    ) {
      await mergeGuestData(ctx, guest, account);
    }
    return null;
  },
});
