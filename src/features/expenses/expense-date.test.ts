import { describe, expect, test } from "vitest";
import { resolvePaidAt, toDateInputValue } from "./expense-date";

const NOW = new Date(2026, 11, 15, 8, 30).getTime();

describe("expense date input @EXP-010", () => {
  test("formats the local date of a timestamp", () => {
    expect(toDateInputValue(NOW)).toBe("2026-12-15");
  });

  test("a new expense dated today lets the backend use the current time", () => {
    expect(resolvePaidAt("2026-12-15", NOW)).toBeUndefined();
  });

  test("a past date is stored at local noon", () => {
    expect(resolvePaidAt("2026-12-14", NOW)).toBe(
      new Date(2026, 11, 14, 12).getTime(),
    );
  });

  test("an unchanged date keeps the exact timestamp of an edited expense", () => {
    const existing = new Date(2026, 11, 10, 17, 45).getTime();
    expect(resolvePaidAt("2026-12-10", NOW, existing)).toBeUndefined();
  });

  test("moving an edited expense to today uses the current time", () => {
    const existing = new Date(2026, 11, 10, 17, 45).getTime();
    expect(resolvePaidAt("2026-12-15", NOW, existing)).toBe(NOW);
  });

  test.each(["", "2026-13-01", "2026-02-30", "2026-12-16", "1999-12-31"])(
    "rejects %j",
    (value) => {
      expect(resolvePaidAt(value, NOW)).toBeNull();
    },
  );
});
