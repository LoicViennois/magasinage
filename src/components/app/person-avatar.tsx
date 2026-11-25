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
}: {
  name: string;
  image?: string | null;
  className?: string;
}) {
  return (
    <Avatar className={className}>
      {image && <AvatarImage src={image} alt="" />}
      <AvatarFallback className="bg-citron font-bold text-citron-foreground">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
