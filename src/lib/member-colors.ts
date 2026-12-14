/**
 * The member palette. The backend gives each member of a group an index
 * (convex/lib/memberColors.ts); the colors themselves are `--member-N` in
 * styles.css, with a light and a dark value that both reach WCAG AA for the
 * initials on top of them. Class names are written out in full so Tailwind
 * finds them.
 */
export const MEMBER_COLOR_STYLES = [
  {
    avatar: "bg-member-0 text-member-0-foreground",
    bar: "bg-member-0",
  },
  {
    avatar: "bg-member-1 text-member-1-foreground",
    bar: "bg-member-1",
  },
  {
    avatar: "bg-member-2 text-member-2-foreground",
    bar: "bg-member-2",
  },
  {
    avatar: "bg-member-3 text-member-3-foreground",
    bar: "bg-member-3",
  },
  {
    avatar: "bg-member-4 text-member-4-foreground",
    bar: "bg-member-4",
  },
  {
    avatar: "bg-member-5 text-member-5-foreground",
    bar: "bg-member-5",
  },
  {
    avatar: "bg-member-6 text-member-6-foreground",
    bar: "bg-member-6",
  },
  {
    avatar: "bg-member-7 text-member-7-foreground",
    bar: "bg-member-7",
  },
  {
    avatar: "bg-member-8 text-member-8-foreground",
    bar: "bg-member-8",
  },
  {
    avatar: "bg-member-9 text-member-9-foreground",
    bar: "bg-member-9",
  },
] as const;

/** Shown for someone without a color: not a member (anymore), or not set yet. */
export const NEUTRAL_MEMBER_STYLE = {
  avatar: "bg-citron text-citron-foreground",
  bar: "bg-citron",
} as const;

export function memberColorStyle(color: number | null | undefined) {
  return (
    (color === undefined || color === null
      ? undefined
      : MEMBER_COLOR_STYLES[color]) ?? NEUTRAL_MEMBER_STYLE
  );
}

/** The color of a member, found in a group's members by user id. */
export function colorOfMember(
  members: ReadonlyArray<{ userId: string; color?: number }>,
  userId: string,
) {
  return members.find((member) => member.userId === userId)?.color;
}
