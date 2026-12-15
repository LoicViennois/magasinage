import { appError } from "./errors";

/**
 * Trims a user-provided label and enforces a length range.
 */
export function cleanText(
  value: string,
  label: string,
  { min = 1, max = 200 }: { min?: number; max?: number } = {},
) {
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw appError(
      "INVALID_ARGUMENT",
      `${label} must be between ${min} and ${max} characters.`,
    );
  }
  return trimmed;
}

const HAS_PICTOGRAPH = /\p{Extended_Pictographic}/u;

/** Trims an emoji chosen by a member and checks it is an emoji. */
export function cleanEmoji(value: string) {
  const emoji = cleanText(value, "Emoji", { max: 16 });
  if (!HAS_PICTOGRAPH.test(emoji)) {
    throw appError("INVALID_ARGUMENT", "Emoji must be an emoji.");
  }
  return emoji;
}
