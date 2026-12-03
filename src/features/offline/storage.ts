/**
 * What the app keeps on the device so it opens without waiting for the
 * network (spec UI-007): whether someone is signed in here, and the last
 * result of the queries a signed-in page shows first.
 *
 * localStorage, not IndexedDB: it reads synchronously, so a page renders
 * its saved data on its very first frame, and the data is small (a list
 * holds at most 500 items to do).
 */
import { convexToJson, jsonToConvex } from "convex/values";
import type { Value } from "convex/values";

const PREFIX = "magasinage:offline:v1:";
const SESSION_KEY = `${PREFIX}session`;
const QUERY_PREFIX = `${PREFIX}query:`;
const SYNCED_AT_KEY = `${PREFIX}synced-at`;

type Storage = Pick<
  globalThis.Storage,
  "getItem" | "setItem" | "removeItem" | "key" | "length"
>;

function storage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    // Storage blocked (private browsing settings): nothing is kept.
    return undefined;
  }
}

/** Whether a session was open on this device the last time it was checked. */
export function hasSessionHint(store = storage()) {
  try {
    return store?.getItem(SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSessionHint(store = storage()) {
  try {
    store?.setItem(SESSION_KEY, "1");
  } catch {
    // Full or blocked: the app waits for the network, as before.
  }
}

/** A stable key for a query and its arguments. */
export function queryKey(name: string, args: Record<string, Value>) {
  return `${QUERY_PREFIX}${name}:${JSON.stringify(convexToJson(args))}`;
}

/** The saved result of a query, or undefined when there is none. */
export function readQuery(key: string, store = storage()): Value | undefined {
  try {
    const saved = store?.getItem(key);
    return saved == null ? undefined : jsonToConvex(JSON.parse(saved));
  } catch {
    return undefined;
  }
}

/**
 * Saves a query's result, and when the app last heard from the server.
 * Only while a session is known: a result arriving after the sign-out stays
 * off the device.
 */
export function writeQuery(
  key: string,
  value: Value,
  now = Date.now(),
  store = storage(),
) {
  if (!hasSessionHint(store)) {
    return;
  }
  try {
    store?.setItem(key, JSON.stringify(convexToJson(value)));
    store?.setItem(SYNCED_AT_KEY, String(now));
  } catch {
    // Full: the page still works, it just will not open offline.
  }
}

/** When the saved data last came from the server, or undefined. */
export function lastSyncedAt(store = storage()) {
  try {
    const saved = Number(store?.getItem(SYNCED_AT_KEY));
    return Number.isFinite(saved) && saved > 0 ? saved : undefined;
  } catch {
    return undefined;
  }
}

/** Forgets the session and every saved result: on sign-out or sign-in. */
export function clearOfflineData(store = storage()) {
  if (!store) {
    return;
  }
  try {
    const keys: Array<string> = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key?.startsWith(PREFIX)) {
        keys.push(key);
      }
    }
    for (const key of keys) {
      store.removeItem(key);
    }
  } catch {
    // Blocked storage holds nothing to clear.
  }
}
