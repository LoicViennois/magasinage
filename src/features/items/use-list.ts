import { useMemo } from "react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { usePendingChanges } from "#/features/offline/use-outbox";
import { useCachedQuery } from "#/features/offline/queries";
import { applyItemChanges, applyStoreChanges, isAboutList } from "./pending";

/** One of a group's lists; without `listId`, its main one (LST-001). */
export type ListRef = { groupId: Id<"groups">; listId?: Id<"lists"> };

/** The arguments naming a list. The main one goes unnamed, as it always has. */
export function listArgs({ groupId, listId }: ListRef): ListRef {
  return listId === undefined ? { groupId } : { groupId, listId };
}

/** My changes not sent yet, without what was added to the other lists. */
function useListChanges({ groupId, listId }: ListRef) {
  const { changes, ids } = usePendingChanges(groupId);
  const own = useMemo(
    () => changes.filter((change) => isAboutList(change, listId)),
    [changes, listId],
  );
  return { changes: own, ids };
}

/** A list's stores as this member left them, sent or not (OFF-001). */
export function useStores(list: ListRef) {
  const saved = useCachedQuery(api.stores.list, listArgs(list));
  const { changes, ids } = useListChanges(list);
  return useMemo(
    () => saved && applyStoreChanges(saved, changes, ids),
    [saved, changes, ids],
  );
}

/** The stores of all the group's lists, sent or not, for its expenses. */
export function useGroupStores(groupId: Id<"groups">) {
  const saved = useCachedQuery(api.stores.listAll, { groupId });
  const { changes, ids } = usePendingChanges(groupId);
  return useMemo(
    () => saved && applyStoreChanges(saved, changes, ids),
    [saved, changes, ids],
  );
}

/** A list's items as this member left them, sent or not (OFF-001). */
export function useItems(list: ListRef) {
  const saved = useCachedQuery(api.items.list, listArgs(list));
  const memory = useCachedQuery(api.items.memory, listArgs(list));
  const stores = useStores(list);
  const { changes, ids } = useListChanges(list);
  return useMemo(
    () =>
      saved &&
      applyItemChanges(saved, changes, ids, { stores: stores ?? [], memory }),
    [saved, changes, ids, stores, memory],
  );
}
