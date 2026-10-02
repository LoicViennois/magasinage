import { ConvexError } from "convex/values";
import type { AppErrorData } from "#convex/lib/errors";
import { m } from "#/i18n";

function isAppErrorData(data: unknown): data is AppErrorData {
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

/**
 * Returns the structured error thrown by `appError` on the backend, or null
 * for unexpected errors (whose details Convex hides in production).
 */
export function getAppError(error: unknown): AppErrorData | null {
  if (error instanceof ConvexError && isAppErrorData(error.data)) {
    return error.data;
  }
  return null;
}

/**
 * A localized message for any error thrown by a Convex function.
 */
export function getErrorMessage(error: unknown) {
  const appError = getAppError(error);
  return appError ? m.errors[appError.code] : m.errors.unknown;
}
