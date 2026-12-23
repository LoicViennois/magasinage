/**
 * The changes waiting to be sent to the server (spec OFF-002), kept on the
 * device so that they survive closing the app. Free of React and Convex, so
 * it can be tested on its own.
 *
 * Every change goes through it, with or without network: a phone often
 * believes it is connected when it is not, and there is then a single path
 * for what the member sees and what is sent.
 *
 * localStorage, like the saved data (storage.ts): it is written before the
 * tap that made the change ends. One key per change, so that two open tabs
 * never overwrite each other's.
 */
import type { Change, Refusal } from "./changes";

const PREFIX = "magasinage:outbox:v1:";
const CHANGE_PREFIX = `${PREFIX}change:`;
const IDS_KEY = `${PREFIX}ids`;
const REFUSED_KEY = `${PREFIX}refused`;

type Storage = Pick<
  globalThis.Storage,
  "getItem" | "setItem" | "removeItem" | "key" | "length"
>;

export type OutboxSnapshot = {
  /** Oldest first: the order they are sent in. */
  changes: ReadonlyArray<Change>;
  /** What the server called the things created here, by local id. */
  ids: Readonly<Record<string, string>>;
  refused: ReadonlyArray<Refusal>;
};

export const EMPTY_OUTBOX: OutboxSnapshot = {
  changes: [],
  ids: {},
  refused: [],
};

function parse<T>(raw: string | null | undefined): T | undefined {
  try {
    return raw == null ? undefined : (JSON.parse(raw) as T);
  } catch {
    return undefined;
  }
}

export function createOutbox(store: Storage | undefined) {
  /** Where each change is kept, in memory too when storage is blocked. */
  let entries = new Map<string, Change>();
  let ids: Record<string, string> = {};
  let refused: Array<Refusal> = [];
  let snapshot = EMPTY_OUTBOX;
  let lastSequence = 0;
  /** The change handed to the network, which can no longer be taken back. */
  let sending: string | undefined;
  const listeners = new Set<() => void>();

  const read = <T>(use: (from: Storage) => T): T | undefined => {
    try {
      return store && use(store);
    } catch {
      return undefined;
    }
  };
  /** False when the device could not keep it (full or blocked storage). */
  const write = (key: string, value: unknown) =>
    read((to) => {
      to.setItem(key, JSON.stringify(value));
      return true;
    }) ?? false;
  const erase = (key: string) => read((from) => from.removeItem(key));

  const storedKeys = () =>
    read((from) => {
      const keys: Array<string> = [];
      for (let i = 0; i < from.length; i++) {
        const key = from.key(i);
        if (key?.startsWith(CHANGE_PREFIX)) {
          keys.push(key);
        }
      }
      return keys;
    }) ?? [];

  const publish = () => {
    snapshot = {
      changes: [...entries.keys()]
        .sort()
        .map((key) => entries.get(key) as Change),
      ids,
      refused,
    };
    for (const listener of listeners) {
      listener();
    }
  };

  /** Reads the device again: at launch, and after another tab wrote. */
  const reload = () => {
    if (!store) {
      return;
    }
    entries = new Map();
    for (const key of storedKeys()) {
      const change = read((from) => parse<Change>(from.getItem(key)));
      if (change) {
        entries.set(key, change);
      }
    }
    // Merged: an open page can still hold ids another tab has forgotten.
    ids = {
      ...ids,
      ...read((from) => parse<Record<string, string>>(from.getItem(IDS_KEY))),
    };
    refused =
      read((from) => parse<Array<Refusal>>(from.getItem(REFUSED_KEY))) ?? [];
    publish();
  };

  const drop = (id: string) => {
    for (const [key, change] of entries) {
      if (change.id === id) {
        entries.delete(key);
        erase(key);
      }
    }
  };

  reload();
  if (entries.size === 0) {
    // Nothing left on the device can refer to them.
    ids = {};
    erase(IDS_KEY);
    publish();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Another tab changed `key` (null: it cleared everything). */
    onStorage(key: string | null) {
      if (key === null || key.startsWith(PREFIX)) {
        reload();
      }
    },

    add(change: Change) {
      // The clock can go back; the order of the changes cannot.
      const newest = [...entries.keys()].sort().at(-1);
      const after = newest ? Number(newest.slice(CHANGE_PREFIX.length)) : 0;
      lastSequence = Math.max(Date.now() * 1000, lastSequence + 1, after + 1);
      const key = CHANGE_PREFIX + String(lastSequence).padStart(17, "0");
      entries.set(key, change);
      write(key, change);
      publish();
    },
    /** Takes back a change not sent yet. False when it is too late. */
    cancel(id: string) {
      if (
        id === sending ||
        !snapshot.changes.some((change) => change.id === id)
      ) {
        return false;
      }
      drop(id);
      publish();
      return true;
    },

    setSending(id: string) {
      sending = id;
    },
    doneSending(id: string) {
      if (sending === id) {
        sending = undefined;
      }
    },
    /** The server applied a change. `result`: the id of what it created. */
    settle(id: string, result: string | null) {
      if (result !== null) {
        // Kept first: closing the app in between only sends it once more.
        ids = { ...ids, [id]: result };
        write(IDS_KEY, ids);
      }
      drop(id);
      publish();
    },
    /** The server refused a change; `refusal` says so to the member. */
    refuse(id: string, refusal: Refusal | null) {
      if (refusal && !refused.some((r) => r.id === id)) {
        refused = [...refused, refusal];
        write(REFUSED_KEY, refused);
      }
      drop(id);
      publish();
    },
    dismissRefused(userId: string) {
      refused = refused.filter((r) => r.userId !== userId);
      write(REFUSED_KEY, refused);
      publish();
    },

    /** Forgets everything: on sign-out, once confirmed (OFF-006). */
    clear() {
      for (const key of [...storedKeys(), IDS_KEY, REFUSED_KEY]) {
        erase(key);
      }
      entries = new Map();
      ids = {};
      refused = [];
      publish();
    },
  };
}

export type Outbox = ReturnType<typeof createOutbox>;

function deviceStorage() {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** The outbox of this device. Always empty on the server. */
export const outbox = createOutbox(deviceStorage());

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => outbox.onStorage(event.key));
}
