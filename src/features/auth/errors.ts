import { m } from "#/i18n";

type BetterAuthError = { code?: string; message?: string; status?: number };

/**
 * Maps a Better Auth client error to a localized message.
 */
export function getAuthErrorMessage(error: BetterAuthError | null) {
  const code = error?.code;
  if (code && code in m.auth.errors) {
    return m.auth.errors[code as keyof typeof m.auth.errors];
  }
  if (error?.status === 429) {
    return m.errors.RATE_LIMITED;
  }
  return m.errors.unknown;
}
