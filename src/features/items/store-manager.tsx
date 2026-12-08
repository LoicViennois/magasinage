import { useEffect, useId, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { ArrowDown, ArrowUp, Check, Plus, Store, Trash2 } from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { normalizeItemName } from "#convex/lib/itemText";
import { useIsLive } from "#/features/offline/queries";
import { Button } from "#/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "#/components/ui/drawer";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";

export type StoreEntry = {
  _id: Id<"stores">;
  _creationTime: number;
  groupId: Id<"groups">;
  name: string;
  order: number;
  createdBy: Id<"users">;
};

/** Default store icon displayed next to store names. */
export function StoreIconBadge({
  className = "size-6",
}: {
  className?: string;
}) {
  return (
    <Store
      aria-hidden="true"
      className={`${className} shrink-0 text-muted-foreground`}
    />
  );
}

/**
 * Computes the new full store ID order when moving `storeId` up or down by one
 * slot among the currently visible (non-empty) store sections.
 */
function reorderVisibleStore(
  allStoreIds: Array<Id<"stores">>,
  visibleStoreIds: Array<Id<"stores">>,
  storeId: Id<"stores">,
  direction: "up" | "down",
): Array<Id<"stores">> | null {
  const visibleIndex = visibleStoreIds.indexOf(storeId);
  if (visibleIndex === -1) {
    return null;
  }
  const targetVisibleIndex =
    direction === "up" ? visibleIndex - 1 : visibleIndex + 1;
  if (targetVisibleIndex < 0 || targetVisibleIndex >= visibleStoreIds.length) {
    return null;
  }
  const targetId = visibleStoreIds[targetVisibleIndex];
  const withoutCurrent = allStoreIds.filter((id) => id !== storeId);
  const targetIndex = withoutCurrent.indexOf(targetId);
  if (targetIndex === -1) {
    return null;
  }
  const insertAt = direction === "up" ? targetIndex : targetIndex + 1;
  return [
    ...withoutCurrent.slice(0, insertAt),
    storeId,
    ...withoutCurrent.slice(insertAt),
  ];
}

/**
 * Responsive Drawer (mobile) / Dialog (desktop) opened via long-press,
 * right-click, or keyboard action on a store header to rename, move, or delete
 * the store.
 */
export function StoreActionsDialog({
  groupId,
  store,
  stores,
  visibleStoreIds,
  onClose,
}: {
  groupId: Id<"groups">;
  store: StoreEntry | null;
  stores: Array<StoreEntry>;
  visibleStoreIds: Array<Id<"stores">>;
  onClose: () => void;
}) {
  const isPhone = useIsMobile();
  const live = useIsLive();
  const renameStore = useMutation(api.stores.rename);
  const removeStore = useMutation(api.stores.remove);
  const reorderStores = useMutation(api.stores.reorder).withOptimisticUpdate(
    (localStore, { groupId: targetGroupId, storeIds }) => {
      const current = localStore.getQuery(api.stores.list, {
        groupId: targetGroupId,
      });
      if (!current) {
        return;
      }
      const byId = new Map(current.map((s) => [s._id, s]));
      const seen = new Set<Id<"stores">>();
      const reordered: Array<StoreEntry> = [];
      for (const id of storeIds) {
        const entry = byId.get(id);
        if (entry && !seen.has(id)) {
          seen.add(id);
          reordered.push({ ...entry, order: reordered.length });
        }
      }
      for (const entry of current) {
        if (!seen.has(entry._id)) {
          reordered.push({ ...entry, order: reordered.length });
        }
      }
      localStore.setQuery(
        api.stores.list,
        { groupId: targetGroupId },
        reordered,
      );
    },
  );

  const inputId = useId();
  const [editingName, setEditingName] = useState("");
  const [pending, setPending] = useState(false);

  const activeStore = store
    ? (stores.find((s) => s._id === store._id) ?? store)
    : null;

  useEffect(() => {
    if (activeStore) {
      setEditingName(activeStore.name);
    }
  }, [activeStore?._id, activeStore?.name]);

  const normalized = normalizeItemName(editingName);
  const isDuplicate =
    activeStore !== null &&
    normalized.length > 0 &&
    stores.some(
      (s) =>
        s._id !== activeStore._id && normalizeItemName(s.name) === normalized,
    );
  const trimmed = editingName.trim();
  const canRename =
    live &&
    !pending &&
    activeStore !== null &&
    trimmed.length > 0 &&
    trimmed !== activeStore.name &&
    !isDuplicate;

  const visibleIndex = activeStore
    ? visibleStoreIds.indexOf(activeStore._id)
    : -1;
  const canMoveUp = live && visibleIndex > 0;
  const canMoveDown =
    live && visibleIndex !== -1 && visibleIndex < visibleStoreIds.length - 1;

  const onRename = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeStore || !canRename) {
      return;
    }
    setPending(true);
    try {
      await renameStore({ storeId: activeStore._id, name: trimmed });
      notifySuccess(m.stores.renamed(trimmed));
      onClose();
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  };

  const onMove = (direction: "up" | "down") => {
    if (!activeStore || !live) {
      return;
    }
    const nextIds = reorderVisibleStore(
      stores.map((s) => s._id),
      visibleStoreIds,
      activeStore._id,
      direction,
    );
    if (!nextIds) {
      return;
    }
    void reorderStores({ groupId, storeIds: nextIds }).catch(notifyError);
  };

  const onRemove = async () => {
    if (!activeStore || !live) {
      return;
    }
    setPending(true);
    try {
      await removeStore({ storeId: activeStore._id });
      notifySuccess(m.stores.deleted(activeStore.name));
      onClose();
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  };

  const body = activeStore && (
    <div className="flex flex-col gap-4">
      <div className="space-y-1.5">
        <form onSubmit={(event) => void onRename(event)} className="flex gap-2">
          <Label htmlFor={inputId} className="sr-only">
            {m.stores.renameLabel}
          </Label>
          <Input
            id={inputId}
            value={editingName}
            onChange={(event) => setEditingName(event.target.value)}
            maxLength={80}
            autoComplete="off"
            disabled={!live}
            aria-invalid={isDuplicate || undefined}
            className="h-11"
          />
          <Button type="submit" disabled={!canRename} className="h-11 shrink-0">
            <Check aria-hidden="true" />
            {m.common.save}
          </Button>
        </form>
        {isDuplicate && (
          <p className="text-xs text-destructive">{m.stores.duplicate}</p>
        )}
      </div>

      {visibleStoreIds.length > 1 && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={!canMoveUp}
            onClick={() => onMove("up")}
            className="h-11"
          >
            <ArrowUp aria-hidden="true" />
            {m.stores.moveUp}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!canMoveDown}
            onClick={() => onMove("down")}
            className="h-11"
          >
            <ArrowDown aria-hidden="true" />
            {m.stores.moveDown}
          </Button>
        </div>
      )}

      <div className="space-y-1.5 pt-1">
        <Button
          type="button"
          variant="outline"
          disabled={!live || pending}
          onClick={() => void onRemove()}
          className="h-11 w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 aria-hidden="true" />
          {m.stores.deleteAction}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          {m.stores.deleteHint}
        </p>
      </div>
    </div>
  );

  const open = activeStore !== null;
  const title = activeStore?.name ?? m.stores.manageTitle;

  if (isPhone) {
    return (
      <Drawer
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        showSwipeHandle
      >
        <DrawerContent className="pb-[env(safe-area-inset-bottom)]">
          <DrawerHeader className="flex-row items-center justify-between gap-3 pb-2 text-left!">
            <div className="flex min-w-0 items-center gap-2">
              <StoreIconBadge className="size-5" />
              <DrawerTitle className="lettering truncate text-2xl">
                {title}
              </DrawerTitle>
            </div>
            <DrawerClose render={<Button variant="ghost" size="sm" />}>
              {m.common.done}
            </DrawerClose>
          </DrawerHeader>
          <div className="px-4 pt-2 pb-6">{body}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 lettering text-2xl">
            <StoreIconBadge className="size-5" />
            <span className="truncate">{title}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            {m.stores.actionsFor(title)}
          </DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Responsive Drawer (mobile) / Dialog (desktop) opened when a member taps the
 * "New store" target at the bottom of the list or drops an item onto it.
 */
export function CreateStoreForItemDialog({
  itemText,
  existingNames,
  open,
  onOpenChange,
  onConfirm,
}: {
  itemText: string | null;
  existingNames: Array<string>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (storeName: string) => Promise<void>;
}) {
  const isPhone = useIsMobile();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);

  const normalized = normalizeItemName(name);
  const isDuplicate =
    !pending &&
    normalized.length > 0 &&
    existingNames.some((n) => normalizeItemName(n) === normalized);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setName("");
    }
    onOpenChange(next);
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || isDuplicate) {
      return;
    }
    setPending(true);
    try {
      await onConfirm(trimmed);
      setName("");
      onOpenChange(false);
    } finally {
      setPending(false);
    }
  };

  const description = itemText
    ? m.stores.newStorePrompt(itemText)
    : m.stores.newStoreEmptyPrompt;

  const form = (
    <div className="space-y-1.5">
      <form onSubmit={(event) => void onSubmit(event)} className="flex gap-2">
        <Label htmlFor={inputId} className="sr-only">
          {m.stores.addLabel}
        </Label>
        <Input
          ref={inputRef}
          id={inputId}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={m.stores.addPlaceholder}
          maxLength={80}
          autoComplete="off"
          autoFocus
          aria-invalid={isDuplicate || undefined}
          className="h-11"
        />
        <Button
          type="submit"
          disabled={pending || !name.trim() || isDuplicate}
          className="h-11 shrink-0"
        >
          <Plus aria-hidden="true" />
          {m.stores.createAndMove}
        </Button>
      </form>
      {isDuplicate && (
        <p className="text-xs text-destructive">{m.stores.duplicate}</p>
      )}
    </div>
  );

  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={handleOpenChange} showSwipeHandle>
        <DrawerContent className="pb-[env(safe-area-inset-bottom)]">
          <DrawerHeader className="flex-row items-center justify-between gap-3 pb-2 text-left!">
            <div className="min-w-0">
              <DrawerTitle className="lettering text-2xl">
                {m.stores.newStore}
              </DrawerTitle>
              <DrawerDescription className="mt-1">
                {description}
              </DrawerDescription>
            </div>
            <DrawerClose render={<Button variant="ghost" size="sm" />}>
              {m.common.cancel}
            </DrawerClose>
          </DrawerHeader>
          <div className="px-4 pt-2 pb-6">{form}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent initialFocus={inputRef} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="lettering text-2xl">
            {m.stores.newStore}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}
