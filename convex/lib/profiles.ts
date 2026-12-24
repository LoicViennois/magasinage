import { v } from "convex/values";
import type { Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { secondaryLists } from "./lists";

/**
 * admin: the first account, created on first launch.
 * user: an account created by a guest who upgraded.
 * guest: an anonymous session created from an invite link.
 */
export const userKindValidator = v.union(
  v.literal("admin"),
  v.literal("user"),
  v.literal("guest"),
);
export type UserKind = Infer<typeof userKindValidator>;

export async function hasAccounts(ctx: QueryCtx) {
  for (const kind of ["admin", "user"] as const) {
    const account = await ctx.db
      .query("users")
      .withIndex("by_kind", (q) => q.eq("kind", kind))
      .first();
    if (account) {
      return true;
    }
  }
  return false;
}

export async function getProfileByAuthId(ctx: QueryCtx, authId: string) {
  return await ctx.db
    .query("users")
    .withIndex("by_authId", (q) => q.eq("authId", authId))
    .unique();
}

/**
 * Called by the Better Auth user trigger, in the same transaction as the
 * account creation. The first non-guest account becomes admin.
 */
export async function createProfile(
  ctx: MutationCtx,
  user: {
    authId: string;
    name: string;
    email: string;
    image?: string;
    isAnonymous: boolean;
  },
) {
  const kind: UserKind = user.isAnonymous
    ? "guest"
    : (await hasAccounts(ctx))
      ? "user"
      : "admin";
  return await ctx.db.insert("users", {
    authId: user.authId,
    name: user.name,
    email: user.email,
    image: user.image,
    kind,
  });
}

/**
 * Moves a guest's group memberships and list items to an account, when a
 * guest signs up or signs in from the same browser. Idempotent.
 */
export async function mergeGuest(
  ctx: MutationCtx,
  guest: Doc<"users">,
  account: Doc<"users">,
) {
  const memberships = await ctx.db
    .query("memberships")
    .withIndex("by_userId", (q) => q.eq("userId", guest._id))
    .take(100);
  for (const membership of memberships) {
    const existing = await ctx.db
      .query("memberships")
      .withIndex("by_groupId_and_userId", (q) =>
        q.eq("groupId", membership.groupId).eq("userId", account._id),
      )
      .unique();
    if (existing) {
      await ctx.db.delete("memberships", membership._id);
    } else {
      await ctx.db.patch("memberships", membership._id, {
        userId: account._id,
      });
    }
    const lists = await secondaryLists(ctx, membership.groupId);
    for (const listId of [undefined, ...lists.map((list) => list._id)]) {
      for (const completed of [false, true]) {
        const items = await ctx.db
          .query("items")
          .withIndex("by_groupId_and_listId_and_completed_and_order", (q) =>
            q
              .eq("groupId", membership.groupId)
              .eq("listId", listId)
              .eq("completed", completed),
          )
          .take(500);
        for (const item of items) {
          if (item.createdBy === guest._id) {
            await ctx.db.patch("items", item._id, { createdBy: account._id });
          }
        }
      }
    }
  }
}
