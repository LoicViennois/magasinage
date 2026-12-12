import { cn } from "cn";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
  return letters.toUpperCase();
}

/**
 * A person's photo, or their initials on a citron sticker, the app's
 * accent color.
 */
export function PersonAvatar({
  name,
  image,
  className,
  fallbackClassName,
}: {
  name: string;
  image?: string | null;
  className?: string;
  fallbackClassName?: string;
}) {
  return (
    <Avatar className={className}>
      {image && <AvatarImage src={image} alt="" />}
      <AvatarFallback
        className={cn(
          "bg-citron font-bold text-citron-foreground",
          fallbackClassName,
        )}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
