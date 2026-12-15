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
import { Check, GripVertical, Pencil, Plus, Store, X } from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { normalizeItemName } from "#convex/lib/itemText";
import { guessStoreEmoji } from "#convex/lib/placeEmoji";
import { useCachedQuery, useIsLive } from "#/features/offline/queries";
import { PhoneAddButton } from "#/components/app/phone-add-button";
import { RoutePending } from "#/components/app/route-status";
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
import { EmojiPicker } from "./emoji-picker";
import { SwipeRow } from "./swipe-row";

export type StoreEntry = {
  _id: Id<"stores">;
  _creationTime: number;
  groupId: Id<"groups">;
  name: string;
  order: number;
  createdBy: Id<"users">;
  emoji: string;
};

/** Icon for the places that are not a store, such as "Without a store". */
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
 * Settings sub-page panel for creating, renaming, reordering, and deleting
 * stores on a group's shopping list.
 */
export function StoresPanel({ groupId }: { groupId: Id<"groups"> }) {
  const stores = useCachedQuery(api.stores.list, { groupId });
  const isPhone = useIsMobile();
  const live = useIsLive();

  if (stores === undefined) {
    return <RoutePending />;
  }

  return (
    <section
      aria-label={m.stores.manageTitle}
      // On a phone, room under the list so the round button hides nothing.
      className={cn("flex flex-col gap-5", isPhone && "pb-20")}
    >
      <p className="pl-1 text-sm text-muted-foreground">
        {m.stores.manageHint}
      </p>
      <StoresManagerBody groupId={groupId} stores={stores} />
      {isPhone && (
        <PhoneAddButton label={m.stores.addTitle} disabled={!live}>
          <AddStoreForm groupId={groupId} autoFocus />
        </PhoneAddButton>
      )}
    </section>
  );
}

/**
 * Adds stores one after the other: after each one the field empties and
 * keeps the focus (and the phone keyboard) for the next.
 */
export function AddStoreForm({
  groupId,
  autoFocus = false,
}: {
  groupId: Id<"groups">;
  autoFocus?: boolean;
}) {
  const stores = useCachedQuery(api.stores.list, { groupId }) ?? [];
  const createStore = useMutation(api.stores.create);
  const live = useIsLive();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  // Until the member picks one, the emoji follows the name being typed.
  const [chosenEmoji, setChosenEmoji] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const emoji = chosenEmoji ?? guessStoreEmoji(name);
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
      await createStore({
        groupId,
        name: trimmed,
        emoji: chosenEmoji ?? undefined,
      });
      setName("");
      setChosenEmoji(null);
      notifySuccess(m.stores.created(trimmed));
      inputRef.current?.focus();
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <form onSubmit={(event) => void onCreate(event)} className="flex gap-2">
        <EmojiPicker
          kind="store"
          itemText={name.trim() || m.stores.addLabel}
          triggerLabel={m.stores.emojiLabel(emoji)}
          emoji={emoji}
          disabled={!live}
          triggerClassName="size-11 border bg-card"
          allowSameEmoji
          onSelect={setChosenEmoji}
        />
        <Label htmlFor={inputId} className="sr-only">
          {m.stores.addLabel}
        </Label>
        <Input
          ref={inputRef}
          id={inputId}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={m.stores.addLabel}
          maxLength={80}
          autoComplete="off"
          autoFocus={autoFocus}
          disabled={!live}
          aria-invalid={isDuplicate || undefined}
          className="h-11"
        />
        <Button
          type="submit"
          disabled={!live || pending || !name.trim() || isDuplicate}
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
  );
}

/** Drags follow the pointer up and down only. */
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

function StoresManagerBody({
  groupId,
  stores,
}: {
  groupId: Id<"groups">;
  stores: Array<StoreEntry>;
}) {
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
  const removeStore = useMutation(api.stores.remove).withOptimisticUpdate(
    (localStore, { storeId }) => {
      const current = localStore.getQuery(api.stores.list, { groupId });
      if (!current) {
        return;
      }
      localStore.setQuery(
        api.stores.list,
        { groupId },
        current.filter((s) => s._id !== storeId),
      );
    },
  );
  const setStoreEmoji = useMutation(api.stores.setEmoji).withOptimisticUpdate(
    (localStore, { storeId, emoji }) => {
      const current = localStore.getQuery(api.stores.list, { groupId });
      if (!current) {
        return;
      }
      localStore.setQuery(
        api.stores.list,
        { groupId },
        current.map((s) => (s._id === storeId ? { ...s, emoji } : s)),
      );
    },
  );
  const isPhone = useIsMobile();
  const live = useIsLive();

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
      {/* A phone adds from the group page's round button. */}
      {!isPhone && <AddStoreForm groupId={groupId} />}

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
            <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
              {stores.map((store) => (
                <SortableStoreRow
                  key={store._id}
                  store={store}
                  live={live}
                  showHandle={stores.length > 1}
                  draggable={live && stores.length > 1 && editingId === null}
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
                  onChangeEmoji={(emoji) =>
                    void setStoreEmoji({ storeId: store._id, emoji }).catch(
                      notifyError,
                    )
                  }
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
  live,
  showHandle,
  draggable,
  editing,
  editingName,
  onEditingNameChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onRemove,
  onChangeEmoji,
}: {
  store: StoreEntry;
  live: boolean;
  showHandle: boolean;
  draggable: boolean;
  editing: boolean;
  editingName: string;
  onEditingNameChange: (value: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onRemove: () => void;
  onChangeEmoji: (emoji: string) => void;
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
    <SwipeRow
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && "relative z-10 shadow-md")}
      innerClassName="min-h-14 justify-between gap-2 py-2 pr-2 pl-4"
      surface="bg-card"
      dragging={isDragging}
      disabled={editing}
      removeLabel={m.stores.remove(store.name)}
      onRemove={onRemove}
    >
      {editing ? (
        <form
          data-no-swipe=""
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
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span data-no-swipe="" data-base-ui-swipe-ignore="">
              <EmojiPicker
                kind="store"
                itemText={store.name}
                emoji={store.emoji}
                disabled={!live}
                triggerClassName="size-10"
                onSelect={onChangeEmoji}
              />
            </span>
            <span className="truncate text-[1.0625rem]">{store.name}</span>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={!live}
              aria-label={m.stores.rename(store.name)}
              onClick={onStartEdit}
            >
              <Pencil aria-hidden="true" />
            </Button>
            {showHandle && (
              <button
                ref={setActivatorNodeRef}
                type="button"
                disabled={!live}
                data-base-ui-swipe-ignore=""
                data-no-swipe=""
                aria-label={m.stores.move(store.name)}
                className="inline-flex size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing disabled:pointer-events-none disabled:opacity-40"
                {...attributes}
                {...listeners}
              >
                <GripVertical aria-hidden="true" className="size-4" />
              </button>
            )}
          </div>
        </>
      )}
    </SwipeRow>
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
  onConfirm: (storeName: string, emoji: string | undefined) => Promise<void>;
}) {
  const isPhone = useIsMobile();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [chosenEmoji, setChosenEmoji] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const emoji = chosenEmoji ?? guessStoreEmoji(name);
  const normalized = normalizeItemName(name);
  const isDuplicate =
    !pending &&
    normalized.length > 0 &&
    existingNames.some((n) => normalizeItemName(n) === normalized);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setName("");
      setChosenEmoji(null);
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
      await onConfirm(trimmed, chosenEmoji ?? undefined);
      setName("");
      setChosenEmoji(null);
      onOpenChange(false);
    } finally {
      setPending(false);
    }
  };

  const form = (
    <div className="space-y-1.5">
      <form onSubmit={(event) => void onSubmit(event)} className="flex gap-2">
        <EmojiPicker
          kind="store"
          itemText={name.trim() || m.stores.addLabel}
          triggerLabel={m.stores.emojiLabel(emoji)}
          emoji={emoji}
          triggerClassName="size-11 border bg-card"
          allowSameEmoji
          onSelect={setChosenEmoji}
        />
        <Label htmlFor={inputId} className="sr-only">
          {m.stores.addLabel}
        </Label>
        <Input
          ref={inputRef}
          id={inputId}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={m.stores.addLabel}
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
