import { useCallback, useSyncExternalStore } from "react";
import type { Id } from "#convex/_generated/dataModel";

/**
 * Which list of each group is open on this device (LST-003). Kept so that the
 * app opens again on the list of the trip, without a word to the other members.
 */
const STORAGE_PREFIX = "magasinage:open-list:";

const opened = new Map<string, Id<"lists"> | undefined>();
const listeners = new Set<() => void>();

function read(groupId: string) {
  if (!opened.has(groupId)) {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STORAGE_PREFIX + groupId);
    } catch {
      // Storage blocked: the main list opens.
    }
    opened.set(groupId, (saved ?? undefined) as Id<"lists"> | undefined);
  }
  return opened.get(groupId);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The id of the open list (none for the main one), and a way to open another. */
export function useOpenListId(groupId: Id<"groups">) {
  const listId = useSyncExternalStore(
    subscribe,
    () => read(groupId),
    () => undefined,
  );
  const open = useCallback(
    (next: Id<"lists"> | undefined) => {
      opened.set(groupId, next);
      try {
        if (next === undefined) {
          localStorage.removeItem(STORAGE_PREFIX + groupId);
        } else {
          localStorage.setItem(STORAGE_PREFIX + groupId, next);
        }
      } catch {
        // Private browsing: the choice lasts until the page closes.
      }
      for (const listener of listeners) {
        listener();
      }
    },
    [groupId],
  );
  return [listId, open] as const;
}
