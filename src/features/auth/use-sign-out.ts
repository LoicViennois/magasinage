import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { toast } from "#/components/ui/toast";
import { m } from "#/i18n";
import { clearAuthTokenCache } from "#/lib/auth-token";
import { authClient } from "#/lib/auth-client";
import { outbox } from "#/features/offline/outbox";
import { clearOfflineData } from "#/features/offline/storage";

/**
 * Signs out, drops cached private data (including what the device keeps
 * to open offline, and changes not sent yet) and returns to the login page
 * without a full page reload. Does nothing without network, but say so.
 */
export function useSignOut() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return async () => {
    try {
      await authClient.signOut();
    } catch {
      // Only the server can end the session. Until then the device keeps
      // everything, changes not sent yet included (OFF-006).
      toast.add({ title: m.offline.signOutNeedsNetwork, type: "error" });
      return;
    }
    queryClient.clear();
    clearOfflineData();
    outbox.clear();
    clearAuthTokenCache();
    await router.invalidate();
    await router.navigate({ to: "/login", replace: true });
  };
}
