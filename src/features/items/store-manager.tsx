import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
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
  ChevronRight,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { normalizeItemName } from "#convex/lib/itemText";
import { guessStoreEmoji } from "#convex/lib/placeEmoji";
import { useIsLive } from "#/features/offline/queries";
import { isLocalId } from "#/features/offline/changes";
import { useCanChange, useMakeChange } from "#/features/offline/use-outbox";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from "#/components/ui/dropdown-menu";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { toast } from "#/components/ui/toast";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { EmojiPicker } from "./emoji-picker";
import type { StoreEntry } from "./pending";
import { SwipeRow } from "./swipe-row";
import { listArgs, useItems, useStores } from "./use-list";
import type { ListRef } from "./use-list";

/**
 * The list's "organize" mode, in place of its items: every store, even empty,
 * to create, rename, reorder and delete, then the way to the item catalog.
 */
export function OrganizeList({ list }: { list: ListRef }) {
  const stores = useStores(list);
  if (stores === undefined) {
    return <RoutePending />;
  }
  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label={m.stores.manageTitle}
        className="flex flex-col gap-4"
      >
        <StoresManagerBody list={list} stores={stores} />
        <NewStore list={list} />
      </section>
      <Link
        to="/groups/$groupId/catalog"
        params={{ groupId: list.groupId }}
        className="group flex min-h-16 items-center gap-3 rounded-3xl border bg-card px-4 py-3 transition-colors outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[1.0625rem]">
            {m.emojiCatalog.sectionTitle}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {m.emojiCatalog.linkHint}
          </span>
        </span>
        <ChevronRight
          aria-hidden="true"
          className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        />
      </Link>
    </div>
  );
}

/** The "New store" row under the stores, which turns into the form. */
function NewStore({ list }: { list: ListRef }) {
  const canChange = useCanChange();
  const [open, setOpen] = useState(false);
  // Closed with the keyboard: the focus goes back to the row.
  const [closed, setClosed] = useState(false);
  if (open) {
    return (
      <AddStoreForm
        list={list}
        autoFocus
        onClose={() => {
          setClosed(true);
          setOpen(false);
        }}
      />
    );
  }
  return (
    <button
      type="button"
      disabled={!canChange}
      autoFocus={closed}
      onClick={() => setOpen(true)}
      className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-3xl border border-dashed border-input px-5 font-semibold text-primary outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
    >
      <Plus aria-hidden="true" className="size-5 shrink-0" />
      {m.stores.newStore}
    </button>
  );
}

/**
 * Adds stores one after the other: after each one the field empties and
 * keeps the focus (and the phone keyboard) for the next.
 */
export function AddStoreForm({
  list,
  autoFocus = false,
  onClose,
}: {
  list: ListRef;
  autoFocus?: boolean;
  /** Called when Escape is pressed in the field. */
  onClose?: () => void;
}) {
  const stores = useStores(list) ?? [];
  const makeChange = useMakeChange(list.groupId);
  const canChange = useCanChange();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  // Until the member picks one, the emoji follows the name being typed.
  const [chosenEmoji, setChosenEmoji] = useState<string | null>(null);

  const emoji = chosenEmoji ?? guessStoreEmoji(name);
  const normalizedInput = normalizeItemName(name);
  const isDuplicate =
    normalizedInput.length > 0 &&
    stores.some((s) => normalizeItemName(s.name) === normalizedInput);

  const onCreate = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || isDuplicate) {
      return;
    }
    makeChange(
      "stores.create",
      { ...listArgs(list), name: trimmed, emoji: chosenEmoji ?? undefined },
      m.offline.changes.addStore(trimmed),
    );
    setName("");
    setChosenEmoji(null);
    notifySuccess(m.stores.created(trimmed));
    inputRef.current?.focus();
  };

  return (
    <div className="space-y-1.5">
      <form onSubmit={onCreate} className="flex gap-2">
        <EmojiPicker
          kind="store"
          itemText={name.trim() || m.stores.addLabel}
          triggerLabel={m.stores.emojiLabel(emoji)}
          emoji={emoji}
          disabled={!canChange}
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
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              onClose?.();
            }
          }}
          disabled={!canChange}
          aria-invalid={isDuplicate || undefined}
          className="h-11"
        />
        <Button
          type="submit"
          disabled={!canChange || !name.trim() || isDuplicate}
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
  list,
  stores,
}: {
  list: ListRef;
  stores: Array<StoreEntry>;
}) {
  const makeChange = useMakeChange(list.groupId);
  const canChange = useCanChange();
  const removeStore = useMutation(api.stores.remove).withOptimisticUpdate(
    (localStore, { storeId }) => {
      const current = localStore.getQuery(api.stores.list, listArgs(list));
      if (!current) {
        return;
      }
      localStore.setQuery(
        api.stores.list,
        listArgs(list),
        current.filter((s) => s._id !== storeId),
      );
    },
  );
  const restoreStore = useMutation(api.stores.restore);
  const itemsToDo = useItems(list)?.active;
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

  /** Whether the name was saved, and the field closed. */
  const onRename = (store: StoreEntry): boolean => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      return false;
    }
    if (trimmed !== store.name) {
      const name = normalizeItemName(trimmed);
      if (
        stores.some(
          (s) => s._id !== store._id && normalizeItemName(s.name) === name,
        )
      ) {
        toast.add({ title: m.stores.duplicate, type: "error" });
        return false;
      }
      makeChange(
        "stores.rename",
        { storeId: store._id, name: trimmed },
        m.offline.changes.renameStore(trimmed),
      );
    }
    setEditingId(null);
    setEditingName("");
    return true;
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
    makeChange(
      "stores.reorder",
      { ...listArgs(list), storeIds: nextIds },
      m.offline.changes.reorderStores,
    );
  };

  const onRemove = async (store: StoreEntry) => {
    try {
      const removedId = await removeStore({ storeId: store._id });
      // The toast stays while it slides away: a second tap must not restore
      // the store twice.
      let restored = false;
      const toastId = toast.add({
        title: m.stores.deleted(store.name),
        timeout: 6000,
        actionProps: {
          children: m.items.undo,
          onClick: () => {
            if (restored) return;
            restored = true;
            toast.close(toastId);
            restoreStore({ removedId }).catch(notifyError);
          },
        },
      });
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <>
      {stores.length === 0 ? (
        <p className="pl-1 text-sm text-pretty text-muted-foreground">
          {m.stores.empty} {m.stores.manageHint}
        </p>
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
                  key={store.clientId ?? store._id}
                  store={store}
                  toDo={
                    itemsToDo?.filter((item) => item.storeId === store._id)
                      .length
                  }
                  // A store not sent yet has nothing on the server to change.
                  live={live && !isLocalId(store._id)}
                  canChange={canChange}
                  showHandle={stores.length > 1}
                  draggable={
                    canChange && stores.length > 1 && editingId === null
                  }
                  editing={editingId === store._id}
                  editingName={editingName}
                  onEditingNameChange={setEditingName}
                  onStartEdit={() => {
                    setEditingId(store._id);
                    setEditingName(store.name);
                  }}
                  onCancelEdit={() => setEditingId(null)}
                  onSaveEdit={() => onRename(store)}
                  onRemove={() => void onRemove(store)}
                  onChangeEmoji={(emoji) =>
                    makeChange(
                      "stores.setEmoji",
                      { storeId: store._id, emoji },
                      m.offline.changes.setStoreEmoji(store.name, emoji),
                    )
                  }
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
    </>
  );
}

function SortableStoreRow({
  store,
  toDo,
  live,
  canChange,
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
  /** How many items are left to buy there, once known. */
  toDo: number | undefined;
  /** The server is within reach, for what cannot wait (OFF-001). */
  live: boolean;
  canChange: boolean;
  showHandle: boolean;
  draggable: boolean;
  editing: boolean;
  editingName: string;
  onEditingNameChange: (value: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  /** Whether it was saved: a name already taken keeps the field open. */
  onSaveEdit: () => boolean;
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

  // A tap on the name offers what can be done with the store, as for an item.
  const [menuOpen, setMenuOpen] = useState(false);
  const name = useRef<HTMLButtonElement>(null);
  // Renaming: the closing menu must leave the focus to the field.
  const renaming = useRef(false);
  // Unset at once when the field closes: a late blur must not save again.
  const open = useRef(false);
  // Back on the name once the field closes with the keyboard.
  const refocus = useRef(false);
  useLayoutEffect(() => {
    open.current = editing;
    if (!editing && refocus.current) {
      name.current?.focus();
    }
    refocus.current = false;
  }, [editing]);
  const save = (focusName: boolean) => {
    if (open.current && onSaveEdit()) {
      open.current = false;
      refocus.current = focusName;
    }
  };
  const cancel = (focusName: boolean) => {
    open.current = false;
    refocus.current = focusName;
    onCancelEdit();
  };

  return (
    <SwipeRow
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && "relative z-10 shadow-md")}
      innerClassName="min-h-15 justify-between gap-2 py-2 pr-2 pl-4"
      surface="bg-card"
      dragging={isDragging}
      disabled={editing || !canChange}
      removeLabel={m.stores.remove(store.name)}
      onRemove={live ? onRemove : undefined}
      editLabel={m.stores.rename(store.name)}
      onEdit={onStartEdit}
    >
      {editing ? (
        <form
          data-no-swipe=""
          onSubmit={(event) => {
            event.preventDefault();
            save(true);
          }}
          // Tapping elsewhere saves, so a stray tap leaves nothing open.
          onBlur={(event) => {
            if (event.currentTarget.contains(event.relatedTarget)) {
              return;
            }
            if (editingName.trim()) {
              save(false);
            } else if (open.current) {
              cancel(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              cancel(true);
            }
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
            autoComplete="off"
            enterKeyHint="done"
            autoFocus
            className="h-10 min-w-0 flex-1 text-[1.0625rem]"
          />
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            aria-label={m.common.save}
            disabled={!editingName.trim()}
            // Keeps the focus in the field, so the press is not a blur.
            onPointerDown={(event) => event.preventDefault()}
            onMouseDown={(event) => event.preventDefault()}
          >
            <Check aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            aria-label={m.common.cancel}
            onPointerDown={(event) => event.preventDefault()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => cancel(true)}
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
                disabled={!canChange}
                triggerClassName="size-10"
                onSelect={onChangeEmoji}
              />
            </span>
            <button
              ref={name}
              type="button"
              disabled={!canChange}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => {
                renaming.current = false;
                setMenuOpen(true);
              }}
              className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default"
            >
              <span className="truncate text-[1.0625rem]">{store.name}</span>
            </button>
            <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
              <DropdownMenuContent
                anchor={name}
                aria-label={m.items.actions(store.name)}
                finalFocus={() => !renaming.current}
                className="w-48 rounded-2xl"
              >
                <DropdownMenuItem
                  className="min-h-12 gap-3 rounded-xl px-3 text-base"
                  onClick={() => {
                    renaming.current = true;
                    onStartEdit();
                  }}
                >
                  <Pencil aria-hidden="true" />
                  {m.items.renameAction}
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  disabled={!live}
                  className="min-h-12 gap-3 rounded-xl px-3 text-base"
                  onClick={onRemove}
                >
                  <Trash2 aria-hidden="true" />
                  {m.items.removeAction}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {toDo !== undefined && (
              <span className="px-1 text-sm whitespace-nowrap text-muted-foreground">
                {m.stores.toDo(toDo)}
              </span>
            )}
            {showHandle && (
              <button
                ref={setActivatorNodeRef}
                type="button"
                disabled={!canChange}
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
  onConfirm: (storeName: string, emoji: string | undefined) => void;
}) {
  const isPhone = useIsMobile();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [chosenEmoji, setChosenEmoji] = useState<string | null>(null);

  const emoji = chosenEmoji ?? guessStoreEmoji(name);
  const normalized = normalizeItemName(name);
  const isDuplicate =
    normalized.length > 0 &&
    existingNames.some((n) => normalizeItemName(n) === normalized);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setName("");
      setChosenEmoji(null);
    }
    onOpenChange(next);
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || isDuplicate) {
      return;
    }
    onConfirm(trimmed, chosenEmoji ?? undefined);
    setName("");
    setChosenEmoji(null);
    onOpenChange(false);
  };

  const form = (
    <div className="space-y-1.5">
      <form onSubmit={onSubmit} className="flex gap-2">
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
          disabled={!name.trim() || isDuplicate}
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
