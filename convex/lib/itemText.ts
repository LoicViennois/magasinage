/**
 * Normalizes an item label for case- and accent-insensitive matching
 * across shopping trips (e.g. "Œufs", "oeufs" and "  Oeufs " all match).
 */
export function normalizeItemName(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replaceAll("œ", "oe")
    .replaceAll("æ", "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}
