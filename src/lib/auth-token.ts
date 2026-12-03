// Client-side cache for the Convex auth token read by the root route.
// Without it, every client navigation would call the getAuth server
// function. The server never caches: each SSR request reads its cookies.

const SIGNED_OUT_TTL_MS = 5 * 60 * 1000;
const EXPIRY_MARGIN_MS = 60 * 1000;

let cache: { token: string | null; validUntil: number } | undefined;

function tokenExpiry(token: string) {
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const exp: unknown = (JSON.parse(json) as { exp?: unknown }).exp;
    return typeof exp === "number" ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}

function store(token: string | null) {
  cache = {
    token,
    validUntil: token
      ? tokenExpiry(token) - EXPIRY_MARGIN_MS
      : Date.now() + SIGNED_OUT_TTL_MS,
  };
}

/** The cached token while it is valid (null when signed out), else undefined. */
export function peekCachedAuthToken() {
  return cache && cache.validUntil > Date.now() ? cache.token : undefined;
}

export async function getCachedAuthToken(
  fetchToken: () => Promise<string | null | undefined>,
) {
  if (typeof window === "undefined") {
    return (await fetchToken()) ?? null;
  }
  if (cache && cache.validUntil > Date.now()) {
    return cache.token;
  }
  const token = (await fetchToken()) ?? null;
  store(token);
  return token;
}

/**
 * Seeds the cache with the token rendered by the server, so the first
 * client navigation does not refetch it.
 */
export function primeAuthToken(token: string | null | undefined) {
  if (typeof window !== "undefined" && cache === undefined) {
    store(token ?? null);
  }
}

/**
 * Call after signing in or out so guards see the new session.
 */
export function clearAuthTokenCache() {
  cache = undefined;
}
