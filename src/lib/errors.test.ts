import { ConvexError } from "convex/values";
import { describe, expect, test } from "vitest";
import { appError, refusals } from "#convex/lib/errors";
import type { AppErrorReason } from "#convex/lib/errors";
import { m } from "#/i18n";
import { messages } from "#/i18n/messages";
import { getErrorMessage } from "./errors";

const reasons = Object.keys(refusals) as Array<AppErrorReason>;

describe("refusals", () => {
  test.each(reasons)("%s is explained on screen @UI-016", (reason) => {
    const message = getErrorMessage(appError(reason, "For the logs."));
    expect(message).toBe(m.refusals[reason]);
    // The vague messages are only a fallback.
    for (const { errors, refusals: explained } of Object.values(messages)) {
      expect(explained[reason].trim()).not.toBe("");
      expect([
        errors.NOT_FOUND,
        errors.INVALID_ARGUMENT,
        errors.CONFLICT,
        errors.FORBIDDEN,
        errors.unknown,
      ]).not.toContain(explained[reason]);
    }
  });

  test("a reason this version does not know falls back to its code", () => {
    // The page and the backend are not always deployed at the same moment.
    const withoutReason = { code: "CONFLICT", message: "Older backend." };
    expect(getErrorMessage(new ConvexError(withoutReason))).toBe(
      m.errors.CONFLICT,
    );
    expect(
      getErrorMessage(new ConvexError({ ...withoutReason, reason: "NEWER" })),
    ).toBe(m.errors.CONFLICT);
  });

  test("an unexpected error shows the generic message", () => {
    expect(getErrorMessage(new Error("Server Error"))).toBe(m.errors.unknown);
  });
});
