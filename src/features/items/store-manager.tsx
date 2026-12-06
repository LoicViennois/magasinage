import { useId, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent, Modifier, UniqueIdentifier } from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "cn";
import { useMutation } from "convex/react";
import {
  Check,
  GripVertical,
  Pencil,
  Plus,
  Store,
  Trash2,
  X,
} from "lucide-react";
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
  DialogTrigger,
} from "#/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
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
 * Trigger button + responsive Drawer/Dialog for creating, renaming,
 * reordering, and deleting stores on a group's shopping list.
 */
export function StoresManager({
  groupId,
  stores,
}: {
  groupId: Id<"groups">;
  stores: Array<StoreEntry>;
}) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isPhone = useIsMobile();
  const live = useIsLive();

  const trigger = (
    <Button
      variant="outline"
      size="sm"
      disabled={!live}
      className="h-9 gap-1.5 rounded-full px-3.5 text-sm"
    >
      <Store aria-hidden="true" className="size-4" />
      <span>{m.stores.manage}</span>
      {stores.length > 0 && (
        <span className="text-xs text-muted-foreground">({stores.length})</span>
      )}
    </Button>
  );

  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={setOpen} showSwipeHandle>
        <DrawerTrigger render={trigger} />
        <DrawerContent className="pb-[env(safe-area-inset-bottom)]">
          <DrawerHeader className="flex-row items-center justify-between gap-3 pb-2 text-left!">
            <div className="min-w-0">
              <DrawerTitle className="lettering text-2xl">
                {m.stores.manageTitle}
              </DrawerTitle>
              <DrawerDescription className="mt-1">
                {m.stores.manageHint}
              </DrawerDescription>
            </div>
            <DrawerClose render={<Button variant="ghost" size="sm" />}>
              {m.common.done}
            </DrawerClose>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pt-2 pb-6">
            <StoresManagerBody
              groupId={groupId}
              stores={stores}
              inputRef={inputRef}
            />
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent initialFocus={inputRef} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="lettering text-2xl">
            {m.stores.manageTitle}
          </DialogTitle>
          <DialogDescription>{m.stores.manageHint}</DialogDescription>
        </DialogHeader>
        <StoresManagerBody
          groupId={groupId}
          stores={stores}
          inputRef={inputRef}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Drags follow the pointer up and down only. */
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

function StoresManagerBody({
  groupId,
  stores,
  inputRef,
}: {
  groupId: Id<"groups">;
  stores: Array<StoreEntry>;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const createStore = useMutation(api.stores.create);
  const renameStore = useMutation(api.stores.rename);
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
        const store = byId.get(id);
        if (store && !seen.has(id)) {
          seen.add(id);
          reordered.push({ ...store, order: reordered.length });
        }
      }
      for (const store of current) {
        if (!seen.has(store._id)) {
          reordered.push({ ...store, order: reordered.length });
        }
      }
      localStore.setQuery(
        api.stores.list,
        { groupId: targetGroupId },
        reordered,
      );
    },
  );
  const removeStore = useMutation(api.stores.remove);

  const inputId = useId();
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [editingId, setEditingId] = useState<Id<"stores"> | null>(null);
  const [editingName, setEditingName] = useState("");

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const storeIds = stores.map((s) => s._id);
  const nameOf = (id: UniqueIdentifier) =>
    stores.find((s) => s._id === id)?.name ?? "";
  const positionOf = (id: UniqueIdentifier | undefined) =>
    id === undefined ? 0 : storeIds.indexOf(id as Id<"stores">) + 1;

  const normalizedInput = normalizeItemName(name);
  const isDuplicate =
    !pending &&
    normalizedInput.length > 0 &&
    stores.some((s) => normalizeItemName(s.name) === normalizedInput);

  const onCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || isDuplicate) {
      return;
    }
    setPending(true);
    try {
      await createStore({ groupId, name: trimmed });
      setName("");
      notifySuccess(m.stores.created(trimmed));
      inputRef.current?.focus();
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  };

  const onRename = async (storeId: Id<"stores">) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      return;
    }
    try {
      await renameStore({ storeId, name: trimmed });
      setEditingId(null);
      setEditingName("");
    } catch (error) {
      notifyError(error);
    }
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) {
      return;
    }
    const oldIndex = storeIds.indexOf(active.id as Id<"stores">);
    const newIndex = storeIds.indexOf(over.id as Id<"stores">);
    if (oldIndex === -1 || newIndex === -1) {
      return;
    }
    const nextIds = arrayMove(storeIds, oldIndex, newIndex);
    void reorderStores({ groupId, storeIds: nextIds }).catch(notifyError);
  };

  const onRemove = async (store: StoreEntry) => {
    try {
      await removeStore({ storeId: store._id });
      notifySuccess(m.stores.deleted(store.name));
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="space-y-1.5">
        <form onSubmit={(event) => void onCreate(event)} className="flex gap-2">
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
            aria-invalid={isDuplicate || undefined}
            className="h-11"
          />
          <Button
            type="submit"
            disabled={pending || !name.trim() || isDuplicate}
            onPointerDown={(event) => event.preventDefault()}
            onMouseDown={(event) => event.preventDefault()}
            className="h-11 shrink-0"
          >
            <Plus aria-hidden="true" />
            {m.stores.add}
          </Button>
        </form>
        {isDuplicate && (
          <p className="text-xs text-destructive">{m.stores.duplicate}</p>
        )}
      </div>

      {stores.length === 0 ? (
        <p className="text-sm text-muted-foreground">{m.stores.empty}</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[verticalOnly]}
          measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          onDragEnd={onDragEnd}
          accessibility={{
            screenReaderInstructions: { draggable: m.stores.moveInstructions },
            announcements: {
              onDragStart: ({ active }) =>
                m.items.movePickedUp(nameOf(active.id)),
              onDragOver: ({ active, over }) =>
                over
                  ? m.items.moveOver(
                      nameOf(active.id),
                      positionOf(over.id),
                      storeIds.length,
                    )
                  : undefined,
              onDragEnd: ({ active, over }) =>
                over
                  ? m.items.moveDropped(
                      nameOf(active.id),
                      positionOf(over.id),
                      storeIds.length,
                    )
                  : m.items.moveCancelled(nameOf(active.id)),
              onDragCancel: ({ active }) =>
                m.items.moveCancelled(nameOf(active.id)),
            },
          }}
        >
          <SortableContext
            items={storeIds}
            strategy={verticalListSortingStrategy}
          >
            <ul className="divide-y divide-dashed overflow-hidden rounded-2xl border bg-card">
              {stores.map((store) => (
                <SortableStoreRow
                  key={store._id}
                  store={store}
                  showHandle={stores.length > 1}
                  draggable={stores.length > 1 && editingId === null}
                  editing={editingId === store._id}
                  editingName={editingName}
                  onEditingNameChange={setEditingName}
                  onStartEdit={() => {
                    setEditingId(store._id);
                    setEditingName(store.name);
                  }}
                  onCancelEdit={() => setEditingId(null)}
                  onSaveEdit={() => void onRename(store._id)}
                  onRemove={() => void onRemove(store)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

function SortableStoreRow({
  store,
  showHandle,
  draggable,
  editing,
  editingName,
  onEditingNameChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onRemove,
}: {
  store: StoreEntry;
  showHandle: boolean;
  draggable: boolean;
  editing: boolean;
  editingName: string;
  onEditingNameChange: (value: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onRemove: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: store._id, disabled: !draggable });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "flex items-center justify-between gap-2 bg-card px-3.5 py-2.5 text-sm",
        isDragging && "relative z-10 shadow-md",
      )}
    >
      {editing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSaveEdit();
          }}
          className="flex min-w-0 flex-1 items-center gap-1.5"
        >
          <Label htmlFor={`rename-${store._id}`} className="sr-only">
            {m.stores.renameLabel}
          </Label>
          <Input
            id={`rename-${store._id}`}
            value={editingName}
            onChange={(event) => onEditingNameChange(event.target.value)}
            maxLength={80}
            autoFocus
            className="h-9"
          />
          <Button
            type="submit"
            variant="ghost"
            size="icon-sm"
            aria-label={m.common.save}
            disabled={!editingName.trim()}
          >
            <Check aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={m.common.cancel}
            onClick={onCancelEdit}
          >
            <X aria-hidden="true" />
          </Button>
        </form>
      ) : (
        <>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {showHandle && (
              <button
                ref={setActivatorNodeRef}
                type="button"
                data-base-ui-swipe-ignore=""
                aria-label={m.stores.move(store.name)}
                className="-ml-1.5 inline-flex size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
                {...attributes}
                {...listeners}
              >
                <GripVertical aria-hidden="true" className="size-4" />
              </button>
            )}
            <StoreIconBadge />
            <span className="truncate font-medium">{store.name}</span>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={m.stores.rename(store.name)}
              onClick={onStartEdit}
            >
              <Pencil aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={m.stores.remove(store.name)}
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onClick={onRemove}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        </>
      )}
    </li>
  );
}

/**
 * Responsive Drawer (mobile) / Dialog (desktop) opened when a member drops an
 * item onto the dynamic "New store" drop zone at the bottom of the list.
 */
export function CreateStoreForItemDialog({
  itemText,
  existingNames,
  open,
  onOpenChange,
  onConfirm,
}: {
  itemText: string;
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
                {m.stores.newStorePrompt(itemText)}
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
          <DialogDescription>
            {m.stores.newStorePrompt(itemText)}
          </DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}
