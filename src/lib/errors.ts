import { ConvexError } from "convex/values";
import type { AppErrorData } from "#convex/lib/errors";
import { m } from "#/i18n";

// The page and the backend are not always deployed at the same moment, so
// the reason may be missing or unknown to this version.
type ReceivedAppError = Omit<AppErrorData, "reason"> & { reason?: unknown };

function isAppErrorData(data: unknown): data is ReceivedAppError {
  return (
    typeof data === "object" &&
    data !== null &&
    "code" in data &&
    typeof data.code === "string" &&
    data.code in m.errors &&
    "message" in data &&
    typeof data.message === "string"
  );
}

function isKnownReason(reason: unknown): reason is AppErrorData["reason"] {
  return typeof reason === "string" && Object.hasOwn(m.refusals, reason);
}

/**
 * Returns the structured error thrown by `appError` on the backend, or null
 * for unexpected errors (whose details Convex hides in production).
 */
export function getAppError(error: unknown): ReceivedAppError | null {
  if (error instanceof ConvexError && isAppErrorData(error.data)) {
    return error.data;
  }
  return null;
}

/** Why the backend refused, or what its code says when the reason is unknown. */
export function getRefusalMessage({
  code,
  reason,
}: {
  code: AppErrorData["code"] | "unknown";
  reason?: unknown;
}) {
  return isKnownReason(reason) ? m.refusals[reason] : m.errors[code];
}

/**
 * A localized message for any error thrown by a Convex function.
 */
export function getErrorMessage(error: unknown) {
  return getRefusalMessage(getAppError(error) ?? { code: "unknown" });
}
