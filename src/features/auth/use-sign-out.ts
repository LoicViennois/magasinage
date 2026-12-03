import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { clearAuthTokenCache } from "#/lib/auth-token";
import { authClient } from "#/lib/auth-client";
import { clearOfflineData } from "#/features/offline/storage";

/**
 * Signs out, drops cached private data (including what the device keeps
 * to open offline) and returns to the login page
 * without a full page reload.
 */
export function useSignOut() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return async () => {
    await authClient.signOut();
    queryClient.clear();
    clearOfflineData();
    clearAuthTokenCache();
    await router.invalidate();
    await router.navigate({ to: "/login", replace: true });
  };
}
