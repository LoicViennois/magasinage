import { useRouter } from "@tanstack/react-router";
import { clearAuthTokenCache } from "#/lib/auth-token";

/**
 * Re-runs route guards with the new session, then leaves the auth page.
 */
export function useAfterSignIn(redirectTo: string) {
  const router = useRouter();
  return async () => {
    clearAuthTokenCache();
    await router.invalidate();
    await router.navigate({ to: redirectTo, replace: true });
  };
}
