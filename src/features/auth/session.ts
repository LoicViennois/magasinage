import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { getToken } from "#/lib/auth-server";
import { getCachedAuthToken, peekCachedAuthToken } from "#/lib/auth-token";
import { hasSessionHint } from "#/features/offline/storage";

/**
 * The Convex token of the request's session, read from its cookies. The
 * app shell (vite.config.ts) is rendered once at build time, for no one.
 */
export const getAuth = createServerFn({ method: "GET" }).handler(async () => {
  if (getRequestHeader("X-TSS_SHELL") === "true") {
    return { token: null, shell: true };
  }
  return { token: (await getToken()) ?? null, shell: false };
});

/**
 * Whether someone is signed in, decided in the browser. A session known on
 * this device is trusted without waiting for the network (spec UI-007):
 * the signed-in layout leaves when the server says it has ended. Without
 * network and without a known session, `offline` says so.
 */
export async function getClientAuth() {
  const cached = peekCachedAuthToken();
  if (cached !== undefined) {
    return { isAuthenticated: cached !== null, token: cached, offline: false };
  }
  if (hasSessionHint()) {
    return { isAuthenticated: true, token: null, offline: false };
  }
  try {
    const token = await getCachedAuthToken(async () => (await getAuth()).token);
    return { isAuthenticated: !!token, token, offline: false };
  } catch (error) {
    if (navigator.onLine) {
      throw error;
    }
    return { isAuthenticated: false, token: null, offline: true };
  }
}
