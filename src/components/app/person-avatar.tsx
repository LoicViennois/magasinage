import { cn } from "cn";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { memberColorStyle } from "#/lib/member-colors";

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
  return letters.toUpperCase();
}

/**
 * A person's photo, or their initials on a sticker: the person's member
 * color in their group, else citron, the app's accent color.
 */
export function PersonAvatar({
  name,
  image,
  color,
  className,
  fallbackClassName,
}: {
  name: string;
  image?: string | null;
  /** The member's palette index (`members[].color` of a group). */
  color?: number | null;
  className?: string;
  fallbackClassName?: string;
}) {
  return (
    <Avatar className={className}>
      {image && <AvatarImage src={image} alt="" />}
      <AvatarFallback
        className={cn(
          "font-bold",
          memberColorStyle(color).avatar,
          fallbackClassName,
        )}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
