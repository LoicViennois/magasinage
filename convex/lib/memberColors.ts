import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { MAX_MEMBERS_PER_GROUP } from "./access";

/**
 * Number of member colors. A color is an index into the palette defined by
 * the frontend (`--member-0` … `--member-9` in styles.css).
 */
export const MEMBER_COLOR_COUNT = 10;

/** How many of a person's oldest memberships are looked at for a preference. */
const PREFERENCE_LOOKUP = 10;

/**
 * Picks the color of a new member: the preferred one if the group does not
 * use it yet, else the next unused one, else (more members than colors) the
 * next among the least used. Distinct colors always win over the preference.
 */
export function chooseMemberColor(
  taken: ReadonlyArray<number>,
  preferred: number,
): number {
  const uses = new Array<number>(MEMBER_COLOR_COUNT).fill(0);
  for (const color of taken) {
    uses[color] += 1;
  }
  const fewest = Math.min(...uses);
  for (let step = 0; step < MEMBER_COLOR_COUNT; step++) {
    const color = (preferred + step) % MEMBER_COLOR_COUNT;
    if (uses[color] === fewest) {
      return color;
    }
  }
  return preferred;
}

/** Spreads people over the palette when they have no color yet anywhere. */
function colorFromId(userId: Id<"users">): number {
  let hash = 0;
  for (const char of userId) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return hash % MEMBER_COLOR_COUNT;
}

/**
 * The color a person would like in a new group: the one of their oldest
 * membership, so it stays the same from group to group when possible.
 */
export async function preferredMemberColor(
  ctx: QueryCtx,
  userId: Id<"users">,
): Promise<number> {
  const oldest = await ctx.db
    .query("memberships")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .take(PREFERENCE_LOOKUP);
  const color = oldest.find((m) => m.color !== undefined)?.color;
  return color ?? colorFromId(userId);
}

/**
 * Gives a color to every member of the group that has none, in order of
 * arrival (members from before colors existed), and returns the colors in use.
 */
export async function fillMemberColors(
  ctx: MutationCtx,
  groupId: Id<"groups">,
): Promise<number[]> {
  const memberships = await ctx.db
    .query("memberships")
    .withIndex("by_groupId_and_userId", (q) => q.eq("groupId", groupId))
    .take(MAX_MEMBERS_PER_GROUP);
  const taken = memberships.flatMap((m) =>
    m.color === undefined ? [] : [m.color],
  );
  const missing = memberships
    .filter((m) => m.color === undefined)
    .sort((a, b) => a._creationTime - b._creationTime);
  for (const membership of missing) {
    const color = chooseMemberColor(
      taken,
      await preferredMemberColor(ctx, membership.userId),
    );
    await ctx.db.patch("memberships", membership._id, { color });
    taken.push(color);
  }
  return taken;
}

/**
 * Adds a user to a group with a color different from the other members'.
 * Members from before colors existed get theirs first, so they keep the
 * colors the group already shows.
 */
export async function insertMembership(
  ctx: MutationCtx,
  membership: {
    groupId: Id<"groups">;
    userId: Id<"users">;
    role: "owner" | "member";
  },
) {
  const taken = await fillMemberColors(ctx, membership.groupId);
  const color = chooseMemberColor(
    taken,
    await preferredMemberColor(ctx, membership.userId),
  );
  return await ctx.db.insert("memberships", { ...membership, color });
}
