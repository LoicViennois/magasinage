import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useConvex } from "convex/react";
import type { FunctionReference } from "convex/server";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { CHANGES, newChangeId } from "./changes";
import type { Change, ChangeArgs, ChangeName, ExpensePreview } from "./changes";
import { EMPTY_OUTBOX, outbox } from "./outbox";
import {
  refreshSavedGroup,
  useCachedQuery,
  useIsLive,
  useSessionQuery,
} from "./queries";
import { sendChanges } from "./sync";

const SIGNED_OUT_RETRY_MS = 5000;

function useOutbox() {
  return useSyncExternalStore(
    outbox.subscribe,
    outbox.getSnapshot,
    () => EMPTY_OUTBOX,
  );
}

/** The person signed in on this device, known without network too. */
function useMyId() {
  return useCachedQuery(api.users.me)?._id;
}

/**
 * Whether the list and the expenses can be changed: with or without network
 * (OFF-001), as soon as the device knows who is signed in.
 */
export function useCanChange() {
  return useMyId() !== undefined;
}

/** My changes to a group not sent yet, oldest first. */
export function usePendingChanges(groupId: Id<"groups">) {
  const { changes, ids } = useOutbox();
  const myId = useMyId();
  const mine = useMemo(
    () => changes.filter((c) => c.groupId === groupId && c.userId === myId),
    [changes, groupId, myId],
  );
  return { changes: mine, ids };
}

/** How many of my changes wait to be sent, and those the server refused. */
export function useOutboxStatus() {
  const { changes, refused } = useOutbox();
  const myId = useMyId();
  return {
    waiting: changes.filter((c) => c.userId === myId).length,
    refused: refused.filter((r) => r.userId === myId),
    dismissRefused: () => {
      if (myId) {
        outbox.dismissRefused(myId);
      }
    },
  };
}

let persistenceAsked = false;

/** Asks the browser not to clear the device's data to make room. */
function askForPersistence() {
  if (!persistenceAsked) {
    persistenceAsked = true;
    // Missing on insecure origins, whatever the types say.
    const { storage } = navigator as { storage?: Partial<StorageManager> };
    void storage?.persist?.().catch(() => undefined);
  }
}

/**
 * Makes a change: shown at once, and sent when there is network. Returns its
 * id, which also names what it creates (an item, a store, an expense) in the
 * changes that follow. `title` says what it does, should it be refused.
 */
export function useMakeChange(groupId: Id<"groups">) {
  const myId = useMyId();
  return useCallback(
    <TName extends ChangeName>(
      name: TName,
      args: ChangeArgs<TName>,
      title: string,
      preview?: (id: string, at: number) => ExpensePreview,
    ) => {
      if (myId === undefined) {
        throw new Error("Changes need a signed-in person.");
      }
      const id = newChangeId();
      const at = Date.now();
      outbox.add({
        id,
        name,
        args,
        userId: myId,
        groupId,
        title,
        at,
        preview: preview?.(id, at),
      } as unknown as Change);
      askForPersistence();
      return id;
    },
    [groupId, myId],
  );
}

/**
 * Sends the waiting changes whenever the server is within reach and has
 * confirmed who is signed in. Mounted once, by the signed-in pages' layout.
 */
export function useSendChanges() {
  const convex = useConvex();
  const me = useSessionQuery(api.users.me);
  const live = useIsLive();
  const { changes } = useOutbox();
  const userId = live ? me?._id : undefined;
  const hasChanges = changes.some((c) => c.userId === userId);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (userId === undefined || !hasChanges) {
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const groups = new Set<string>();
    const run = async () => {
      const outcome = await sendChanges({
        outbox,
        userId,
        isStopped: () => stopped,
        send: (change, args) => {
          groups.add(change.groupId);
          const mutation = CHANGES[change.name] as FunctionReference<
            "mutation",
            "public",
            Record<string, unknown>,
            string | null
          >;
          return convex.mutation(mutation, args);
        },
      });
      if (outcome === "signedOut" && !stopped) {
        timer = setTimeout(() => setRetry((n) => n + 1), SIGNED_OUT_RETRY_MS);
      }
      for (const groupId of groups) {
        await refreshSavedGroup(convex, groupId as Id<"groups">);
      }
    };
    void run();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [convex, userId, hasChanges, retry]);
}
