import { describe, expect, test, vi } from "vitest";
import {
  activateCleanup,
  handleFetch,
  installPrecache,
  isShellPath,
  precacheName,
} from "./worker";
import type { CacheLike, CacheStorageLike, PrecacheEntry } from "./worker";

class FakeCache implements CacheLike {
  private store = new Map<string, Response>();

  async match(
    request: Request | string,
    options?: CacheQueryOptions,
  ): Promise<Response | undefined> {
    const rawUrl = typeof request === "string" ? request : request.url;
    const target = normalizeUrl(rawUrl, options?.ignoreSearch ?? false);
    for (const [key, res] of this.store.entries()) {
      if (normalizeUrl(key, options?.ignoreSearch ?? false) === target) {
        return res.clone();
      }
    }
    return undefined;
  }

  async put(request: Request | string, response: Response): Promise<void> {
    const url = typeof request === "string" ? request : request.url;
    this.store.set(url, response.clone());
  }

  urls() {
    return [...this.store.keys()];
  }
}

function normalizeUrl(url: string, ignoreSearch: boolean) {
  const parsed = new URL(url);
  if (ignoreSearch) {
    parsed.search = "";
  }
  return parsed.href;
}

class FakeCacheStorage implements CacheStorageLike {
  caches = new Map<string, FakeCache>();

  async open(name: string): Promise<FakeCache> {
    let cache = this.caches.get(name);
    if (!cache) {
      cache = new FakeCache();
      this.caches.set(name, cache);
    }
    return cache;
  }

  async keys(): Promise<string[]> {
    return [...this.caches.keys()];
  }

  async delete(name: string): Promise<boolean> {
    return this.caches.delete(name);
  }
}

const ORIGIN = "https://magasinage.loicviennois.com";

function navRequest(path: string): Request {
  const req = new Request(`${ORIGIN}${path}`, { method: "GET" });
  Object.defineProperty(req, "mode", { value: "navigate" });
  return req;
}

describe("isShellPath", () => {
  test("matches signed-in pages only @UI-007", () => {
    expect(isShellPath("/")).toBe(true);
    expect(isShellPath("/groups/abc123")).toBe(true);
    expect(isShellPath("/groups/abc123/")).toBe(true);
    expect(isShellPath("/account")).toBe(true);
    expect(isShellPath("/account/")).toBe(true);

    expect(isShellPath("/login")).toBe(false);
    expect(isShellPath("/forgot-password")).toBe(false);
    expect(isShellPath("/invite/token")).toBe(false);
    expect(isShellPath("/groups/abc/extra")).toBe(false);
  });
});

describe("service worker precache isolation and offline navigation", () => {
  test("serves the active worker's own app shell, ignoring older caches @UI-007 @UI-008", async () => {
    const storage = new FakeCacheStorage();
    const oldCache = await storage.open(precacheName("old-rev"));
    await oldCache.put(
      `${ORIGIN}/app-shell`,
      new Response("<html>old-version</html>", {
        headers: { "Content-Type": "text/html" },
      }),
    );

    const currentName = precacheName("new-rev");
    const newCache = await storage.open(currentName);
    await newCache.put(
      `${ORIGIN}/app-shell`,
      new Response("<html>new-version</html>", {
        headers: { "Content-Type": "text/html" },
      }),
    );

    const res = await handleFetch({
      request: navRequest("/groups/g1"),
      origin: ORIGIN,
      cacheName: currentName,
      caches: storage,
      fetchFn: () => Promise.reject(new Error("offline")),
    });

    expect(res).toBeDefined();
    expect(await res.text()).toBe("<html>new-version</html>");
  });

  test("falls back to the cached offline page for non-shell navigations when offline @UI-007", async () => {
    const storage = new FakeCacheStorage();
    const currentName = precacheName("rev1");
    const cache = await storage.open(currentName);
    await cache.put(
      `${ORIGIN}/offline`,
      new Response("<h1>Hors connexion</h1>", {
        headers: { "Content-Type": "text/html" },
      }),
    );

    const res = await handleFetch({
      request: navRequest("/forgot-password"),
      origin: ORIGIN,
      cacheName: currentName,
      caches: storage,
      fetchFn: () => Promise.reject(new Error("offline")),
    });

    expect(res).toBeDefined();
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Hors connexion");
  });

  test("never returns a network error on navigation even if the cache is empty while offline @UI-007", async () => {
    const storage = new FakeCacheStorage();
    const currentName = precacheName("rev1");

    const res = await handleFetch({
      request: navRequest("/"),
      origin: ORIGIN,
      cacheName: currentName,
      caches: storage,
      fetchFn: () => Promise.reject(new Error("offline")),
    });

    expect(res).toBeDefined();
    expect(res.type).not.toBe("error");
    expect(res.headers.get("Content-Type")).toContain("text/html");
    expect(await res.text()).toContain("Hors connexion");
  });

  test("strips the redirected flag before caching responses during install @UI-007", async () => {
    const storage = new FakeCacheStorage();
    const currentName = precacheName("rev1");
    const entries: PrecacheEntry[] = [
      { url: "/app-shell", revision: "rev1" },
      { url: "assets/index-abc.js", revision: null },
    ];

    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      const res = new Response(`body:${url}`, {
        status: 200,
        headers: { "Content-Type": "text/html" },
      });
      if (url.includes("/app-shell")) {
        Object.defineProperty(res, "redirected", { value: true });
      }
      return res;
    });

    await installPrecache({
      entries,
      origin: ORIGIN,
      cacheName: currentName,
      caches: storage,
      fetchFn,
    });

    const cache = await storage.open(currentName);
    const cachedShell = await cache.match(`${ORIGIN}/app-shell`);
    expect(cachedShell).toBeDefined();
    expect(cachedShell!.redirected).toBe(false);
    expect(await cachedShell!.text()).toBe(`body:${ORIGIN}/app-shell`);
  });

  test("activateCleanup deletes previous version caches and legacy workbox caches @UI-008", async () => {
    const storage = new FakeCacheStorage();
    await storage.open(
      "workbox-precache-v2-https://magasinage.loicviennois.com/",
    );
    await storage.open(precacheName("old-rev"));
    const currentName = precacheName("new-rev");
    await storage.open(currentName);

    await activateCleanup(storage, currentName);

    expect(await storage.keys()).toEqual([currentName]);
  });
});
