import {
  customCtx,
  customMutation,
  customQuery,
} from "convex-helpers/server/customFunctions";
import { mutation, query } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { appError } from "./errors";

/**
 * Returns the signed-in user's profile or null.
 */
export async function getUser(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    return null;
  }
  // Better Auth issues the JWT, so `subject` is the Better Auth user id.
  return await ctx.db
    .query("users")
    .withIndex("by_authId", (q) => q.eq("authId", identity.subject))
    .unique();
}

/**
 * Returns the signed-in user's profile or throws UNAUTHENTICATED.
 */
export async function requireUser(ctx: QueryCtx | MutationCtx) {
  const user = await getUser(ctx);
  if (!user) {
    throw appError("UNAUTHENTICATED", "You must be signed in.");
  }
  return user;
}

/**
 * Throws ACCOUNT_REQUIRED for guests (invite-link sessions). Use it for
 * actions reserved to real accounts, like creating groups or inviting.
 */
export function requireAccount(user: Doc<"users">) {
  if (user.kind === "guest") {
    throw appError(
      "ACCOUNT_REQUIRED",
      "Create an account to do this. Guests can only use shared groups.",
    );
  }
}

/**
 * Throws FORBIDDEN unless the user is the admin.
 */
export function requireAdmin(user: Doc<"users">) {
  if (user.kind !== "admin") {
    throw appError("FORBIDDEN", "Only the administrator can do this.");
  }
}

/**
 * A public query that requires a signed-in user, exposed as `ctx.user`.
 * Use it for every query that reads private data.
 */
export const authedQuery = customQuery(
  query,
  customCtx(async (ctx) => ({ user: await requireUser(ctx) })),
);

/**
 * A public mutation that requires a signed-in user, exposed as `ctx.user`.
 * Use it for every mutation; never accept a user id as an argument.
 */
export const authedMutation = customMutation(
  mutation,
  customCtx(async (ctx) => ({ user: await requireUser(ctx) })),
);
