import { useRouter } from "@tanstack/react-router";
import { clearAuthTokenCache } from "#/lib/auth-token";
import { clearOfflineData } from "#/features/offline/storage";

/**
 * Re-runs route guards with the new session, then leaves the auth page.
 */
export function useAfterSignIn(redirectTo: string) {
  const router = useRouter();
  return async () => {
    // Data saved on the device belongs to whoever was signed in before.
    clearOfflineData();
    clearAuthTokenCache();
    await router.invalidate();
    await router.navigate({ to: redirectTo, replace: true });
  };
}
