import { cn } from "cn";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";

// Produce-stand colors; dark ink on each reaches at least 9:1.
const tints = [
  "bg-[#ffd23f]", // citron
  "bg-[#9fe2bf]", // menthe
  "bg-[#ffbf9e]", // pêche
  "bg-[#bfcbfa]", // bleuet
  "bg-[#d4e8a8]", // céleri
  "bg-[#f9b4c8]", // framboise
];

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
  return letters.toUpperCase();
}

/** Always the same color for the same person, on every page. */
function tintFor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return tints[Math.abs(hash) % tints.length];
}

/**
 * A person's photo, or their initials on their own produce color.
 */
export function PersonAvatar({
  id,
  name,
  image,
  className,
}: {
  id: string;
  name: string;
  image?: string | null;
  className?: string;
}) {
  return (
    <Avatar className={className}>
      {image && <AvatarImage src={image} alt="" />}
      <AvatarFallback className={cn("font-bold text-[#10291d]", tintFor(id))}>
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
