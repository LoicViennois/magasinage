import { useMemo } from "react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { usePendingChanges } from "#/features/offline/use-outbox";
import { useCachedQuery } from "#/features/offline/queries";
import { applyItemChanges, applyStoreChanges } from "./pending";

/** The group's stores as this member left them, sent or not (OFF-001). */
export function useStores(groupId: Id<"groups">) {
  const saved = useCachedQuery(api.stores.list, { groupId });
  const { changes, ids } = usePendingChanges(groupId);
  return useMemo(
    () => saved && applyStoreChanges(saved, changes, ids),
    [saved, changes, ids],
  );
}

/** The group's items as this member left them, sent or not (OFF-001). */
export function useItems(groupId: Id<"groups">) {
  const saved = useCachedQuery(api.items.list, { groupId });
  const memory = useCachedQuery(api.items.memory, { groupId });
  const stores = useStores(groupId);
  const { changes, ids } = usePendingChanges(groupId);
  return useMemo(
    () =>
      saved &&
      applyItemChanges(saved, changes, ids, { stores: stores ?? [], memory }),
    [saved, changes, ids, stores, memory],
  );
}
