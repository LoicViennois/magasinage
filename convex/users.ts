import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import {
  env,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { leaveAllGroups } from "./groups";
import { isDemoEmail } from "./lib/demo";
import { appError } from "./lib/errors";
import {
  authedMutation,
  authedQuery,
  getUser,
  requireAdmin,
} from "./lib/functions";
import { redactEmail } from "./lib/redact";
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
 * Every account, newest first, with redacted emails. Admin only.
 */
export const listAccounts = authedQuery({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(
    v.object({
      _id: v.id("users"),
      _creationTime: v.number(),
      kind: userKindValidator,
      name: v.string(),
      email: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    const result = await ctx.db
      .query("users")
      .order("desc")
      .paginate(args.paginationOpts);
    return {
      ...result,
      page: result.page.map((user) => ({
        _id: user._id,
        _creationTime: user._creationTime,
        kind: user.kind,
        name: user.name,
        // Guests have a placeholder address, not a real one.
        email: user.kind === "guest" ? null : redactEmail(user.email),
      })),
    };
  },
});

/**
 * Deletes an account, admin only (ACC-016). Access ends at once: the profile
 * goes in this transaction, the Better Auth user and its sessions right after.
 */
export const deleteAccount = authedMutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAdmin(ctx.user);
    if (args.userId === ctx.user._id) {
      throw appError("OWN_ACCOUNT", "You cannot delete your own account.");
    }
    const user = await ctx.db.get("users", args.userId);
    if (!user) {
      throw appError("ACCOUNT_NOT_FOUND", "Account not found.");
    }
    await leaveAllGroups(ctx, user._id);
    await ctx.db.delete("users", user._id);
    await ctx.scheduler.runAfter(0, internal.users.deleteAuthUser, {
      authId: user.authId,
    });
    return null;
  },
});

/**
 * Deletes a Better Auth user with its sessions and sign-in methods. Called
 * directly on the component, so the user trigger does not run: the profile
 * is already gone.
 */
export const deleteAuthUser = internalMutation({
  args: { authId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const model of ["session", "account"] as const) {
      let cursor: string | null = null;
      let isDone = false;
      while (!isDone) {
        const result: { isDone: boolean; continueCursor: string } =
          await ctx.runMutation(components.betterAuth.adapter.deleteMany, {
            input: {
              model,
              where: [{ field: "userId", value: args.authId }],
            },
            paginationOpts: { numItems: 100, cursor },
          });
        isDone = result.isDone;
        cursor = result.continueCursor;
      }
    }
    await ctx.runMutation(components.betterAuth.adapter.deleteOne, {
      input: { model: "user", where: [{ field: "_id", value: args.authId }] },
    });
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
    if (env.SEED_DEMO_DATA === "true" && isDemoEmail(args.email)) {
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
