/** Earliest date the backend accepts for an expense (see EXP-010). */
export const MIN_EXPENSE_DATE = "2000-01-01";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Formats a timestamp as the local `YYYY-MM-DD` value of a date input. */
export function toDateInputValue(timestamp: number): string {
  const date = new Date(timestamp);
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Turns the chosen local date into the `paidAt` to send to the backend.
 *
 * - `null`: the value is not a valid date between 2000 and today.
 * - `undefined`: send nothing; the backend dates a new expense now, and an
 *   edited expense keeps its exact timestamp.
 * - a number: the instant to store, now for today and local noon otherwise.
 */
export function resolvePaidAt(
  value: string,
  now: number,
  existingPaidAt?: number,
): number | null | undefined {
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const [year, month, day] = [match[1], match[2], match[3]].map(Number);
  const noon = new Date(year, month - 1, day, 12);
  if (
    noon.getFullYear() !== year ||
    noon.getMonth() !== month - 1 ||
    noon.getDate() !== day
  ) {
    return null;
  }
  if (value < MIN_EXPENSE_DATE || value > toDateInputValue(now)) return null;
  if (
    existingPaidAt !== undefined &&
    value === toDateInputValue(existingPaidAt)
  ) {
    return undefined;
  }
  if (value === toDateInputValue(now)) {
    return existingPaidAt === undefined ? undefined : now;
  }
  return noon.getTime();
}
