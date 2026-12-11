import {
  SHELL_URL,
  activateCleanup,
  handleFetch,
  installPrecache,
  precacheName,
} from "./features/pwa/worker";
import type { PrecacheEntry } from "./features/pwa/worker";

interface ExtendableEventLike extends Event {
  waitUntil: (promise: Promise<unknown>) => void;
}

interface FetchEventLike extends ExtendableEventLike {
  readonly request: Request;
  respondWith: (response: Response | Promise<Response>) => void;
}

interface MessageEventLike extends ExtendableEventLike {
  readonly data: unknown;
}

interface ServiceWorkerScopeLike {
  readonly location: Location;
  readonly caches: CacheStorage;
  readonly clients: { claim: () => Promise<void> };
  __WB_MANIFEST: Array<PrecacheEntry | string>;
  skipWaiting: () => Promise<void>;
  addEventListener: ((
    type: "install",
    listener: (event: ExtendableEventLike) => void,
  ) => void) & ((
    type: "activate",
    listener: (event: ExtendableEventLike) => void,
  ) => void) & ((
    type: "fetch",
    listener: (event: FetchEventLike) => void,
  ) => void) & ((
    type: "message",
    listener: (event: MessageEventLike) => void,
  ) => void);
}

const sw = self as unknown as ServiceWorkerScopeLike;

// Replaced at build time by vite-plugin-pwa (injectManifest) — must stay
// literally `self.__WB_MANIFEST` after TypeScript erasure.
const rawManifest = (self as unknown as ServiceWorkerScopeLike).__WB_MANIFEST;
const manifest: Array<PrecacheEntry> = rawManifest.map((entry) =>
  typeof entry === "string" ? { url: entry, revision: null } : entry,
);

const revision =
  manifest.find((entry) => entry.url === SHELL_URL)?.revision ?? "v1";
const CACHE_NAME = precacheName(revision);
const ORIGIN = sw.location.origin;
const PRECACHE_URLS = new Set(
  manifest.map((entry) => new URL(entry.url, ORIGIN).href),
);

sw.addEventListener("message", (event) => {
  const data = event.data as { type?: unknown } | null | undefined;
  if (data && data.type === "SKIP_WAITING") {
    void sw.skipWaiting();
  }
});

sw.addEventListener("install", (event) => {
  event.waitUntil(
    installPrecache({
      entries: manifest,
      origin: ORIGIN,
      cacheName: CACHE_NAME,
      caches: sw.caches,
      fetchFn: (input, init) => fetch(input, init),
    }),
  );
});

sw.addEventListener("activate", (event) => {
  event.waitUntil(
    activateCleanup(sw.caches, CACHE_NAME).then(() => sw.clients.claim()),
  );
});

sw.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }
  const url = new URL(request.url);
  if (url.origin !== ORIGIN) {
    return;
  }
  if (request.mode !== "navigate" && !PRECACHE_URLS.has(url.href)) {
    return;
  }
  event.respondWith(
    handleFetch({
      request,
      origin: ORIGIN,
      cacheName: CACHE_NAME,
      caches: sw.caches,
      fetchFn: (input, init) => fetch(input, init),
    }),
  );
});
