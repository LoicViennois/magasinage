/**
 * Pure service worker caching and routing logic, kept free of `self` globals
 * so it can be unit-tested in Vitest and bundled synchronously by `src/sw.ts`.
 */

export interface PrecacheEntry {
  url: string;
  revision: string | null;
}

export interface CacheLike {
  match: (
    request: Request | string,
    options?: CacheQueryOptions,
  ) => Promise<Response | undefined>;
  put: (request: Request | string, response: Response) => Promise<void>;
}

export interface CacheStorageLike {
  open: (cacheName: string) => Promise<CacheLike>;
  keys: () => Promise<string[]>;
  delete: (cacheName: string) => Promise<boolean>;
}

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export const SHELL_URL = "/app-shell";
export const OFFLINE_URL = "/offline";
const CACHE_PREFIX = "magasinage-precache-";

// Signed-in pages open from the precached app shell without waiting for the
// network (spec UI-007).
const SHELL_ROUTES = [/^\/$/, /^\/groups\/[^/]+\/?$/, /^\/account\/?$/];

export function precacheName(revision: string) {
  return `${CACHE_PREFIX}${revision}`;
}

export function isShellPath(pathname: string) {
  return SHELL_ROUTES.some((pattern) => pattern.test(pathname));
}

/**
 * Last-resort offline HTML returned only if both the network and the precached
 * `/offline` page are unavailable, so Chrome never shows `ERR_FAILED`.
 */
function fallbackOfflineResponse(): Response {
  const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hors connexion | Magasinage</title>
</head>
<body>
<main>
<h1>Hors connexion</h1>
<p>Vérifiez votre connexion puis réessayez.</p>
<button type="button" onclick="location.reload()">Réessayer</button>
</main>
<script>addEventListener("online", function () { location.reload(); });</script>
</body>
</html>`;
  return new Response(html, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

/**
 * Strips the `redirected` flag from a response before caching: Chrome rejects
 * redirected responses served by a service worker for `mode: "navigate"`
 * requests (`redirect: "manual"`) with `ERR_FAILED`.
 */
async function cleanResponse(response: Response): Promise<Response> {
  if (!response.redirected) {
    return response;
  }
  const body = await response.arrayBuffer();
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: new Headers(response.headers),
  });
}

/**
 * Finds an unchanged content-hashed asset in an earlier precache so deploys
 * do not re-download unchanged chunks or fonts.
 */
async function reuseHashedAsset(
  caches: CacheStorageLike,
  currentCacheName: string,
  href: string,
): Promise<Response | undefined> {
  const names = await caches.keys();
  for (const name of names) {
    if (name === currentCacheName || !name.startsWith(CACHE_PREFIX)) {
      continue;
    }
    const oldCache = await caches.open(name);
    const hit = await oldCache.match(href, { ignoreVary: true });
    if (hit && hit.ok && !hit.redirected) {
      return hit;
    }
  }
  return undefined;
}

/**
 * Populates this service worker's versioned cache with every entry from the
 * precache manifest. Throws if any entry fails to fetch so a broken build
 * never activates.
 */
export async function installPrecache({
  entries,
  origin,
  cacheName,
  caches,
  fetchFn,
}: {
  entries: ReadonlyArray<PrecacheEntry>;
  origin: string;
  cacheName: string;
  caches: CacheStorageLike;
  fetchFn: FetchLike;
}): Promise<void> {
  const cache = await caches.open(cacheName);
  await Promise.all(
    entries.map(async (entry) => {
      const href = new URL(entry.url, origin).href;
      const existing = await cache.match(href, { ignoreVary: true });
      if (existing) {
        return;
      }
      if (entry.revision === null) {
        const reused = await reuseHashedAsset(caches, cacheName, href);
        if (reused) {
          await cache.put(href, reused);
          return;
        }
      }
      // Bypass the browser HTTP cache for unhashed/revisioned entries
      // (/app-shell, /offline, icons) so an install never caches a stale file.
      const response = await fetchFn(
        href,
        entry.revision !== null ? { cache: "reload" } : undefined,
      );
      if (!response.ok) {
        throw new Error(`Precache failed for ${href}: ${response.status}`);
      }
      await cache.put(href, await cleanResponse(response));
    }),
  );
}

/**
 * Removes every cache belonging to older builds (including legacy Workbox
 * precaches) once this service worker activates.
 */
export async function activateCleanup(
  caches: CacheStorageLike,
  currentCacheName: string,
): Promise<void> {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name !== currentCacheName)
      .map((name) => caches.delete(name)),
  );
}

/**
 * Handles a navigation or precached-asset GET request using ONLY this worker's
 * versioned cache, preventing cross-version cache pollution and `ERR_FAILED`.
 */
export async function handleFetch({
  request,
  origin,
  cacheName,
  caches,
  fetchFn,
}: {
  request: Request;
  origin: string;
  cacheName: string;
  caches: CacheStorageLike;
  fetchFn: FetchLike;
}): Promise<Response> {
  const url = new URL(request.url);
  const cache = await caches.open(cacheName);

  const matchInCurrentCache = (path: string) =>
    cache.match(new URL(path, origin).href, {
      ignoreSearch: true,
      ignoreVary: true,
    });

  if (request.mode === "navigate") {
    if (isShellPath(url.pathname)) {
      const shell = await matchInCurrentCache(SHELL_URL);
      if (shell) {
        return shell;
      }
    }
    try {
      return await fetchFn(request);
    } catch {
      return (
        (await matchInCurrentCache(OFFLINE_URL)) ?? fallbackOfflineResponse()
      );
    }
  }

  const cachedAsset = await cache.match(url.href, { ignoreVary: true });
  if (cachedAsset) {
    return cachedAsset;
  }
  return fetchFn(request);
}
