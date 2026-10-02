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
