import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type {
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  Modifier,
  UniqueIdentifier,
} from "@dnd-kit/core";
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
import type { OptimisticLocalStore } from "convex/browser";
import {
  ChevronRight,
  CircleCheck,
  Plus,
  ShoppingBasket,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "#convex/_generated/api";
import {
  useCachedQuery,
  useIsLive,
  useSessionQuery,
} from "#/features/offline/queries";
import type { Doc, Id } from "#convex/_generated/dataModel";
import { normalizeItemName } from "#convex/lib/itemText";
import { RoutePending } from "#/components/app/route-status";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { toast } from "#/components/ui/toast";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import {
  CreateStoreForItemDialog,
  StoreActionsDialog,
  StoreIconBadge,
} from "./store-manager";
import type { StoreEntry } from "./store-manager";

/**
 * The group's shared checklist. Every member sees changes in real time;
 * toggles and deletions are applied optimistically.
 */
export function ItemList({ groupId }: { groupId: Id<"groups"> }) {
  const items = useCachedQuery(api.items.list, { groupId });
  const stores = useCachedQuery(api.stores.list, { groupId }) ?? [];
  const clearCompleted = useMutation(api.items.clearCompleted);
  const createStore = useMutation(api.stores.create);
  const [showCompleted, setShowCompleted] = useShowCompleted();
  const [emptyNewStoreOpen, setEmptyNewStoreOpen] = useState(false);
  const isPhone = useIsMobile();
  const live = useIsLive();

  if (items === undefined) {
    return <RoutePending />;
  }

  const onClear = async () => {
    try {
      let hasMore = true;
      while (hasMore) {
        ({ hasMore } = await clearCompleted({ groupId }));
      }
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    // On a phone, room under the list so the round button hides nothing.
    <div
      className={isPhone ? "flex flex-col gap-4 pb-20" : "flex flex-col gap-6"}
    >
      {/* A phone adds from the group page's round button. */}
      {!isPhone && <AddItemForm groupId={groupId} />}

      {items.active.length === 0 ? (
        <div className="flex flex-col gap-3">
          {/* One item tall, so checking the last item moves nothing below. */}
          <p className="flex min-h-11 items-center gap-4 rounded-3xl border border-dashed border-input box-content pl-5 text-[1.0625rem] text-muted-foreground">
            <ShoppingBasket aria-hidden="true" className="size-6 shrink-0" />
            {m.items.empty}
          </p>
          <button
            type="button"
            disabled={!live}
            onClick={() => setEmptyNewStoreOpen(true)}
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-3xl border border-dashed border-input bg-card/40 px-4 py-2.5 text-left text-muted-foreground transition-colors outline-none hover:border-primary/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Plus
                aria-hidden="true"
                className="size-5 shrink-0 text-primary"
              />
              <span className="lettering truncate text-lg text-foreground">
                {m.stores.newStore}
              </span>
            </span>
          </button>
          <CreateStoreForItemDialog
            itemText={null}
            existingNames={stores.map((s) => s.name)}
            open={emptyNewStoreOpen}
            onOpenChange={setEmptyNewStoreOpen}
            onConfirm={async (storeName) => {
              try {
                await createStore({ groupId, name: storeName });
                notifySuccess(m.stores.created(storeName));
              } catch (error) {
                notifyError(error);
              }
            }}
          />
        </div>
      ) : (
        <ActiveItems groupId={groupId} items={items.active} stores={stores} />
      )}

      {items.completed.length > 0 && (
        <section aria-labelledby="completed-heading" className="space-y-2">
          <div className="flex items-center gap-1 pr-[calc(0.25rem+1px)] pl-[calc(1rem+1px)]">
            <h3
              id="completed-heading"
              onClick={() => setShowCompleted(!showCompleted)}
              className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 select-none hover:text-foreground/80"
            >
              <CircleCheck
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground"
              />
              <span className="lettering truncate text-lg">
                {m.items.completedHeading(items.completed.length)}
              </span>
            </h3>
            <Button
              variant="ghost"
              size="icon"
              aria-label={m.items.clearCompleted}
              title={m.items.clearCompleted}
              className="size-11 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              disabled={!live}
              onClick={() => void onClear()}
            >
              <Trash2 aria-hidden="true" />
            </Button>
            <button
              type="button"
              aria-expanded={showCompleted}
              aria-controls="completed-items"
              aria-label={m.items.completedHeading(items.completed.length)}
              onClick={() => setShowCompleted(!showCompleted)}
              className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground/80 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <ChevronRight
                aria-hidden="true"
                className={cn(
                  "size-5 transition-transform",
                  showCompleted && "rotate-90",
                )}
              />
            </button>
          </div>
          {/* Done items stay on the page, off the white sheet. */}
          <ul
            id="completed-items"
            hidden={!showCompleted}
            className="divide-y divide-dashed overflow-hidden rounded-3xl border border-dashed border-input"
          >
            {items.completed.map((item) => (
              <ItemRow key={item._id} item={item} surface="bg-background" />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const SHOW_COMPLETED_KEY = "show-completed-items";
const COLLAPSED_STORES_KEY = "collapsed-stores";

/**
 * Whether the done items are unfolded, remembered on this device. Lists
 * only render in the browser, so storage can be read on the first render.
 */
function useShowCompleted() {
  const [show, setShow] = useState(() => {
    try {
      return localStorage.getItem(SHOW_COMPLETED_KEY) === "true";
    } catch {
      return false;
    }
  });
  const update = (next: boolean) => {
    setShow(next);
    try {
      localStorage.setItem(SHOW_COMPLETED_KEY, String(next));
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
  };
  return [show, update] as const;
}

/** Which store sections are folded, remembered on this device. */
function useCollapsedStores() {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(COLLAPSED_STORES_KEY);
      if (!raw) {
        return new Set();
      }
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? new Set(parsed.filter((v): v is string => typeof v === "string"))
        : new Set();
    } catch {
      return new Set();
    }
  });
  const toggle = (storeId: Id<"stores">) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(storeId)) {
        next.delete(storeId);
      } else {
        next.add(storeId);
      }
      try {
        localStorage.setItem(COLLAPSED_STORES_KEY, JSON.stringify([...next]));
      } catch {
        // Private browsing: the choice lasts until the page closes.
      }
      return next;
    });
  };
  return [collapsed, toggle] as const;
}

/**
 * Adds items one after the other: after each one the field empties and
 * keeps the focus (and the phone keyboard) for the next. Below the field,
 * suggests common items and items often bought together with those already
 * on the list.
 */
export function AddItemForm({
  groupId,
  autoFocus = false,
}: {
  groupId: Id<"groups">;
  autoFocus?: boolean;
}) {
  const addItem = useMutation(api.items.add);
  // Saved data shown without network cannot be changed (spec UI-007).
  const live = useIsLive();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);

  const trimmedQuery = text.trim();
  const query = normalizeItemName(text);
  const suggestions = useSessionQuery(api.items.suggestions, {
    groupId,
    limit: 10,
    query: trimmedQuery || undefined,
  });
  const lastSuggestions = useRef<NonNullable<typeof suggestions>>([]);
  if (suggestions !== undefined) {
    lastSuggestions.current = suggestions;
  }

  const submitValue = async (value: string, clearInput: boolean) => {
    if (!value.trim()) {
      return;
    }
    setPending(true);
    try {
      await addItem({ groupId, text: value });
      if (clearInput) {
        setText("");
      }
      input.current?.focus();
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await submitValue(text, true);
  };

  const visibleSuggestions =
    suggestions ??
    lastSuggestions.current
      .filter((s) => !query || normalizeItemName(s.text).includes(query))
      .slice(0, 10);
  const hasPaired = visibleSuggestions.some((s) => s.reason === "paired");

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={(event) => void onSubmit(event)} className="flex gap-2">
        <Label htmlFor="new-item" className="sr-only">
          {m.items.addLabel}
        </Label>
        <Input
          ref={input}
          id="new-item"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={200}
          autoComplete="off"
          autoFocus={autoFocus}
          disabled={!live}
          className="h-12"
        />
        <Button
          type="submit"
          size="lg"
          disabled={pending || !live || !text.trim()}
          // A press would move the focus to the button, and the phone keyboard
          // would close then open again: the field keeps the focus instead.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          className="text-sm"
        >
          <Plus aria-hidden="true" />
          {m.items.add}
        </Button>
      </form>

      {visibleSuggestions.length > 0 && (
        <section
          aria-label={m.items.suggestions.heading}
          className="flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-medium">{m.items.suggestions.heading}</span>
            {hasPaired && (
              <span className="inline-flex items-center gap-1">
                <Sparkles
                  aria-hidden="true"
                  className="size-3.5 text-primary"
                />
                {m.items.suggestions.pairedHint}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {visibleSuggestions.map((suggestion) => {
              const paired = suggestion.reason === "paired";
              return (
                <button
                  key={suggestion.text}
                  type="button"
                  disabled={pending}
                  aria-label={m.items.suggestions.add(suggestion.text)}
                  onPointerDown={(event) => event.preventDefault()}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() =>
                    void submitValue(suggestion.text, query.length > 0)
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                    paired
                      ? "border-primary/40 bg-secondary font-medium text-secondary-foreground hover:bg-secondary/80"
                      : "border-border bg-card text-foreground hover:bg-accent",
                  )}
                >
                  {paired && (
                    <Sparkles
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-primary"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className="shrink-0 text-base leading-none"
                  >
                    {suggestion.emoji}
                  </span>
                  <span>{suggestion.text}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

type ListArgs = { groupId: Id<"groups"> };
type ListItem = Doc<"items"> & { emoji: string };

/** List order: items without a saved place first, then by place. */
function byListOrder(a: ListItem, b: ListItem) {
  const placeA = a.order ?? Number.NEGATIVE_INFINITY;
  const placeB = b.order ?? Number.NEGATIVE_INFINITY;
  if (placeA !== placeB) {
    return placeA < placeB ? -1 : 1;
  }
  return a._creationTime - b._creationTime;
}

/** Drags follow the finger up and down only. */
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

/**
 * Only auto-scroll vertically scrollable containers (the page, a sheet),
 * never a horizontal-only container like the phone's swipeable tabs.
 */
const verticalAutoScroll = {
  canScroll(element: Element) {
    if (element === element.ownerDocument.scrollingElement) {
      return true;
    }
    return /(auto|scroll|overlay)/.test(getComputedStyle(element).overflowY);
  },
};

/** How long a finger rests on a row before the row follows it, in ms. */
const HOLD_TO_DRAG = { delay: 250, tolerance: 8 };

/** A short buzz marks the pick-up (Safari has no vibration). */
function buzz() {
  if ("vibrate" in navigator) {
    navigator.vibrate(10);
  }
}

const STORE_DROP_PREFIX = "store-drop:";
const UNSTORED_DROP_ID = "store-drop:none";
const NEW_STORE_DROP_ID = "store-drop:new";

function storeDropId(storeId: Id<"stores">) {
  return `${STORE_DROP_PREFIX}${storeId}`;
}

function parseStoreDrop(
  id: UniqueIdentifier,
):
  | { kind: "store"; storeId: Id<"stores"> }
  | { kind: "none" }
  | { kind: "new" }
  | null {
  if (typeof id !== "string" || !id.startsWith(STORE_DROP_PREFIX)) {
    return null;
  }
  if (id === UNSTORED_DROP_ID) {
    return { kind: "none" };
  }
  if (id === NEW_STORE_DROP_ID) {
    return { kind: "new" };
  }
  return {
    kind: "store",
    storeId: id.slice(STORE_DROP_PREFIX.length) as Id<"stores">,
  };
}

const UNSTORED_KEY = "__unstored__" as const;
type ContainerKey = Id<"stores"> | typeof UNSTORED_KEY;

const CONTAINER_DROP_PREFIX = "container:";

function containerDropId(key: ContainerKey) {
  return `${CONTAINER_DROP_PREFIX}${key}`;
}

function parseContainerDrop(id: UniqueIdentifier): ContainerKey | null {
  if (typeof id !== "string" || !id.startsWith(CONTAINER_DROP_PREFIX)) {
    return null;
  }
  const key = id.slice(CONTAINER_DROP_PREFIX.length);
  return key === UNSTORED_KEY ? UNSTORED_KEY : (key as Id<"stores">);
}

type DragPreview = {
  itemId: Id<"items">;
  sourceContainer: ContainerKey;
  /** Snapshot of containers at drag start, updated live as the item moves across stores. */
  containers: Record<string, Array<Id<"items">>>;
  /** Keeps the unstored list mounted if it was visible at drag start, preventing layout jumps. */
  hadUnstored: boolean;
  /** Store IDs visible at drag start, kept mounted during the drag. */
  visibleStoreIds: Array<Id<"stores">>;
};

function findContainer(
  containers: Record<string, Array<Id<"items">>>,
  id: UniqueIdentifier,
): ContainerKey | null {
  const parsedContainer = parseContainerDrop(id);
  if (parsedContainer !== null && parsedContainer in containers) {
    return parsedContainer;
  }
  for (const [key, list] of Object.entries(containers)) {
    if (list.includes(id as Id<"items">)) {
      return key === UNSTORED_KEY ? UNSTORED_KEY : (key as Id<"stores">);
    }
  }
  return null;
}

/**
 * The items to do, grouped by store and ordered within each store.
 * Empty stores and a "New store" zone stay hidden at rest and appear
 * dynamically at the bottom as drop targets while dragging an item.
 */
function ActiveItems({
  groupId,
  items,
  stores,
}: {
  groupId: Id<"groups">;
  items: Array<ListItem>;
  stores: Array<StoreEntry>;
}) {
  const args = { groupId };
  const [activeDragId, setActiveDragId] = useState<Id<"items"> | null>(null);
  const [dragPreview, setDragPreview] = useState<DragPreview | null>(null);
  const [collapsedStores, toggleStore] = useCollapsedStores();
  const [editingStore, setEditingStore] = useState<StoreEntry | null>(null);
  const [pendingNewStore, setPendingNewStore] = useState<
    { kind: "empty" } | { kind: "item"; id: Id<"items">; text: string } | null
  >(null);
  const live = useIsLive();
  const createStore = useMutation(api.stores.create);

  const move = useMutation(api.items.move).withOptimisticUpdate(
    (localStore, { itemId, beforeItemId, storeId }) => {
      const current = localStore.getQuery(api.items.list, args);
      if (!current) {
        return;
      }
      const moved = current.active.find((i) => i._id === itemId);
      if (!moved) {
        return;
      }
      const nextStoreId =
        storeId === null
          ? undefined
          : storeId !== undefined
            ? storeId
            : moved.storeId;
      const updated: ListItem = { ...moved, storeId: nextStoreId };
      const others = current.active.filter((i) => i._id !== itemId);
      const index =
        beforeItemId === null
          ? others.length
          : others.findIndex((i) => i._id === beforeItemId);
      if (index === -1) {
        others.push(updated);
      } else {
        others.splice(index, 0, updated);
      }
      localStore.setQuery(api.items.list, args, { ...current, active: others });
    },
  );
  const sensors = useSensors(
    // Moving before the delay is scrolling or sliding instead, for a mouse
    // and for a finger alike.
    useSensor(MouseSensor, { activationConstraint: HOLD_TO_DRAG }),
    useSensor(TouchSensor, { activationConstraint: HOLD_TO_DRAG }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const storeById = new Map(stores.map((s) => [s._id, s]));
  const itemById = new Map(items.map((i) => [i._id, i]));
  const unstored = items.filter(
    (item) => !item.storeId || !storeById.has(item.storeId),
  );
  const storeGroups = stores.map((store) => ({
    store,
    items: items.filter((item) => item.storeId === store._id),
  }));
  const nonEmptyStores = storeGroups.filter((g) => g.items.length > 0);

  // The item that follows each one in its store at rest, to restore on undo.
  const nextIds = new Map<Id<"items">, Id<"items"> | null>();
  for (const bucket of [unstored, ...nonEmptyStores.map((g) => g.items)]) {
    for (const [at, item] of bucket.entries()) {
      nextIds.set(item._id, bucket[at + 1]?._id ?? null);
    }
  }

  const resolvePreviewItems = (key: ContainerKey): Array<ListItem> =>
    (dragPreview?.containers[key] ?? [])
      .map((id) => itemById.get(id))
      .filter((i): i is ListItem => i !== undefined);

  const displayUnstored = dragPreview
    ? resolvePreviewItems(UNSTORED_KEY)
    : unstored;
  const showUnstoredList = dragPreview
    ? dragPreview.hadUnstored || displayUnstored.length > 0
    : unstored.length > 0;
  const displayStores = dragPreview
    ? dragPreview.visibleStoreIds
        .map((storeId) => storeById.get(storeId))
        .filter((s): s is StoreEntry => s !== undefined)
        .map((store) => ({ store, items: resolvePreviewItems(store._id) }))
    : nonEmptyStores;
  const emptyStores = dragPreview
    ? stores
        .filter((s) => !dragPreview.visibleStoreIds.includes(s._id))
        .map((store) => ({ store, items: [] as Array<ListItem> }))
    : storeGroups.filter((g) => g.items.length === 0);

  // Flat visual order of all active items across stores.
  const orderedItems = [
    ...displayUnstored,
    ...displayStores.flatMap((g) => g.items),
  ];
  const ids = orderedItems.map((i) => i._id);
  const draggedItem =
    activeDragId !== null ? itemById.get(activeDragId) : undefined;
  const currentDragContainer = dragPreview
    ? findContainer(dragPreview.containers, dragPreview.itemId)
    : null;

  const textOf = (id: UniqueIdentifier) =>
    itemById.get(id as Id<"items">)?.text ?? "";
  const positionOf = (id: UniqueIdentifier | undefined) =>
    id === undefined ? 0 : ids.indexOf(id as Id<"items">) + 1;
  const dropStoreName = (id: UniqueIdentifier) => {
    const parsed = parseStoreDrop(id);
    if (!parsed) {
      return null;
    }
    if (parsed.kind === "none") {
      return m.stores.unsectioned;
    }
    if (parsed.kind === "new") {
      return m.stores.newStore;
    }
    return storeById.get(parsed.storeId)?.name ?? null;
  };

  const storeIdOf = (item: ListItem) =>
    item.storeId && storeById.has(item.storeId) ? item.storeId : undefined;

  const onDragStart = ({ active }: DragStartEvent) => {
    buzz();
    const itemId = active.id as Id<"items">;
    const item = itemById.get(itemId);
    const sourceContainer: ContainerKey =
      (item ? storeIdOf(item) : undefined) ?? UNSTORED_KEY;
    const containers: Record<string, Array<Id<"items">>> = {
      [UNSTORED_KEY]: unstored.map((i) => i._id),
    };
    for (const { store, items: storeItems } of nonEmptyStores) {
      containers[store._id] = storeItems.map((i) => i._id);
    }
    setActiveDragId(itemId);
    setDragPreview({
      itemId,
      sourceContainer,
      containers,
      hadUnstored: unstored.length > 0,
      visibleStoreIds: nonEmptyStores.map((g) => g.store._id),
    });
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || parseStoreDrop(over.id)) {
      return;
    }
    setDragPreview((prev) => {
      if (!prev) {
        return prev;
      }
      const activeId = active.id as Id<"items">;
      const activeContainer = findContainer(prev.containers, activeId);
      const overContainer = findContainer(prev.containers, over.id);
      if (
        !activeContainer ||
        !overContainer ||
        activeContainer === overContainer
      ) {
        return prev;
      }

      const activeItems = prev.containers[activeContainer] ?? [];
      const overItems = prev.containers[overContainer] ?? [];
      const overItemIdx = overItems.indexOf(over.id as Id<"items">);

      let newIndex: number;
      if (overItemIdx === -1) {
        newIndex = overItems.length;
      } else {
        const translated = active.rect.current.translated;
        const activeCenterY = translated
          ? translated.top + translated.height / 2
          : null;
        const overCenterY = over.rect.top + over.rect.height / 2;
        const isBelowOverItem =
          activeCenterY !== null && activeCenterY > overCenterY;
        newIndex = overItemIdx + (isBelowOverItem ? 1 : 0);
      }

      const nextActiveItems = activeItems.filter((id) => id !== activeId);
      const nextOverItems = [
        ...overItems.slice(0, newIndex),
        activeId,
        ...overItems.slice(newIndex),
      ];

      return {
        ...prev,
        containers: {
          ...prev.containers,
          [activeContainer]: nextActiveItems,
          [overContainer]: nextOverItems,
        },
      };
    });
  };

  const onDragCancel = () => {
    setActiveDragId(null);
    setDragPreview(null);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const preview = dragPreview;
    setActiveDragId(null);
    setDragPreview(null);
    if (!over) {
      return;
    }
    const itemId = active.id as Id<"items">;
    const dropTarget = parseStoreDrop(over.id);
    if (dropTarget) {
      if (dropTarget.kind === "new") {
        const dragged = itemById.get(itemId);
        if (dragged) {
          setPendingNewStore({
            kind: "item",
            id: dragged._id,
            text: dragged.text,
          });
        }
        return;
      }
      void move({
        itemId,
        beforeItemId: null,
        storeId: dropTarget.kind === "none" ? null : dropTarget.storeId,
      }).catch(notifyError);
      return;
    }

    if (!preview) {
      return;
    }
    const currentContainer = findContainer(preview.containers, itemId);
    if (!currentContainer) {
      return;
    }
    const siblings = preview.containers[currentContainer] ?? [];
    const activeIdx = siblings.indexOf(itemId);
    const overIdx = siblings.indexOf(over.id as Id<"items">);
    const reordered =
      activeIdx !== -1 && overIdx !== -1 && activeIdx !== overIdx
        ? arrayMove(siblings, activeIdx, overIdx)
        : siblings;
    const beforeItemId = reordered[reordered.indexOf(itemId) + 1] ?? null;
    const targetStoreId =
      currentContainer === UNSTORED_KEY ? null : currentContainer;

    const originalItem = itemById.get(itemId);
    const originalStoreId = originalItem
      ? (storeIdOf(originalItem) ?? null)
      : null;
    const originalNextId = nextIds.get(itemId) ?? null;
    if (targetStoreId === originalStoreId && beforeItemId === originalNextId) {
      return;
    }

    void move({
      itemId,
      beforeItemId,
      storeId: targetStoreId,
    }).catch(notifyError);
  };

  const showUnstoredDropZone =
    activeDragId !== null &&
    !(dragPreview?.hadUnstored ?? unstored.length > 0) &&
    draggedItem?.storeId !== undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[verticalOnly]}
      autoScroll={verticalAutoScroll}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragCancel={onDragCancel}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: { draggable: m.items.moveInstructions },
        announcements: {
          onDragStart: ({ active }) => m.items.movePickedUp(textOf(active.id)),
          onDragOver: ({ active, over }) => {
            if (!over) return undefined;
            const storeName = dropStoreName(over.id);
            if (storeName) {
              return m.stores.moveOverStore(textOf(active.id), storeName);
            }
            return m.items.moveOver(
              textOf(active.id),
              positionOf(over.id),
              ids.length,
            );
          },
          onDragEnd: ({ active, over }) => {
            if (!over) return m.items.moveCancelled(textOf(active.id));
            const storeName = dropStoreName(over.id);
            if (storeName) {
              return m.stores.moveDroppedStore(textOf(active.id), storeName);
            }
            return m.items.moveDropped(
              textOf(active.id),
              positionOf(over.id),
              ids.length,
            );
          },
          onDragCancel: ({ active }) =>
            m.items.moveCancelled(textOf(active.id)),
        },
      }}
    >
      <div className="flex flex-col gap-2 sm:gap-3.5">
        {showUnstoredList && (
          <DroppableSortableList
            containerKey={UNSTORED_KEY}
            items={displayUnstored}
            highlighted={
              dragPreview !== null &&
              currentDragContainer === UNSTORED_KEY &&
              dragPreview.sourceContainer !== UNSTORED_KEY
            }
            nextIds={nextIds}
          />
        )}

        {displayStores.map(({ store, items: storeItems }) => {
          const headingId = `store-heading-${store._id}`;
          const listId = `store-items-${store._id}`;
          const expanded = !collapsedStores.has(store._id);
          return (
            <section
              key={store._id}
              aria-labelledby={headingId}
              className="space-y-1"
            >
              <StoreSectionHeader
                store={store}
                itemCount={storeItems.length}
                headingId={headingId}
                listId={listId}
                expanded={expanded}
                live={live}
                onToggle={() => toggleStore(store._id)}
                onOpenActions={() => setEditingStore(store)}
              />
              <DroppableSortableList
                id={listId}
                containerKey={store._id}
                items={storeItems}
                hidden={!expanded}
                highlighted={
                  dragPreview !== null &&
                  currentDragContainer === store._id &&
                  dragPreview.sourceContainer !== store._id
                }
                nextIds={nextIds}
              />
            </section>
          );
        })}

        <div className="flex flex-col gap-2.5 pt-1">
          {activeDragId !== null && (
            <>
              {emptyStores.map(({ store }) => (
                <EmptyStoreDropZone
                  key={store._id}
                  id={storeDropId(store._id)}
                  name={store.name}
                  hint={m.stores.dropHint}
                />
              ))}
              {showUnstoredDropZone && (
                <EmptyStoreDropZone
                  id={UNSTORED_DROP_ID}
                  name={m.stores.unsectioned}
                  hint={m.stores.unsectionedDropHint}
                />
              )}
            </>
          )}
          <NewStoreTarget
            dragging={activeDragId !== null}
            disabled={!live}
            onClick={() => setPendingNewStore({ kind: "empty" })}
          />
        </div>
      </div>
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {draggedItem ? <DraggedRow item={draggedItem} /> : null}
        </DragOverlay>,
        document.body,
      )}
      <StoreActionsDialog
        groupId={groupId}
        store={editingStore}
        stores={stores}
        visibleStoreIds={displayStores.map((s) => s.store._id)}
        onClose={() => setEditingStore(null)}
      />
      <CreateStoreForItemDialog
        itemText={
          pendingNewStore?.kind === "item" ? pendingNewStore.text : null
        }
        existingNames={stores.map((s) => s.name)}
        open={pendingNewStore !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingNewStore(null);
          }
        }}
        onConfirm={async (storeName) => {
          if (!pendingNewStore) {
            return;
          }
          try {
            const storeId = await createStore({ groupId, name: storeName });
            if (pendingNewStore.kind === "item") {
              await move({
                itemId: pendingNewStore.id,
                beforeItemId: null,
                storeId,
              });
            }
            notifySuccess(m.stores.created(storeName));
          } catch (error) {
            notifyError(error);
          }
        }}
      />
    </DndContext>
  );
}

function DroppableSortableList({
  id,
  containerKey,
  items,
  hidden = false,
  highlighted = false,
  nextIds,
}: {
  id?: string;
  containerKey: ContainerKey;
  items: Array<ListItem>;
  hidden?: boolean;
  highlighted?: boolean;
  nextIds: Map<Id<"items">, Id<"items"> | null>;
}) {
  // Only act as a droppable when temporarily empty during a drag, so items can
  // be dragged back into the container without competing with item hit targets.
  const { setNodeRef } = useDroppable({
    id: containerDropId(containerKey),
    disabled: items.length > 0,
  });
  return (
    <SortableContext
      id={containerKey}
      items={items.map((i) => i._id)}
      strategy={verticalListSortingStrategy}
    >
      <ul
        ref={setNodeRef}
        id={id}
        hidden={hidden}
        className={cn(
          "min-h-11 divide-y divide-dashed overflow-hidden rounded-3xl border bg-card transition-colors",
          highlighted && "border-primary ring-2 ring-primary/20",
        )}
      >
        {items.map((item) => (
          <SortableItemRow
            key={item._id}
            item={item}
            nextId={nextIds.get(item._id) ?? null}
          />
        ))}
      </ul>
    </SortableContext>
  );
}

const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_PX = 8;

function StoreSectionHeader({
  store,
  itemCount,
  headingId,
  listId,
  expanded,
  live,
  onToggle,
  onOpenActions,
}: {
  store: StoreEntry;
  itemCount: number;
  headingId: string;
  listId: string;
  expanded: boolean;
  live: boolean;
  onToggle: () => void;
  onOpenActions: () => void;
}) {
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);

  const cancelLongPress = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
  };

  useEffect(() => cancelLongPress, []);

  return (
    <div className="flex items-center gap-1 pr-[calc(0.25rem+1px)] pl-[calc(1rem+1px)]">
      <h3 id={headingId} className="min-w-0 flex-1">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onPointerDown={(event) => {
            if (!live || event.button !== 0) {
              return;
            }
            longPressedRef.current = false;
            startRef.current = { x: event.clientX, y: event.clientY };
            cancelLongPress();
            startRef.current = { x: event.clientX, y: event.clientY };
            timerRef.current = window.setTimeout(() => {
              timerRef.current = null;
              longPressedRef.current = true;
              if ("vibrate" in navigator) {
                navigator.vibrate(10);
              }
              onOpenActions();
            }, LONG_PRESS_MS);
          }}
          onPointerMove={(event) => {
            if (!startRef.current) {
              return;
            }
            const dx = event.clientX - startRef.current.x;
            const dy = event.clientY - startRef.current.y;
            if (Math.hypot(dx, dy) > LONG_PRESS_MOVE_PX) {
              cancelLongPress();
            }
          }}
          onPointerUp={cancelLongPress}
          onPointerCancel={cancelLongPress}
          onPointerLeave={cancelLongPress}
          onContextMenu={(event) => {
            event.preventDefault();
            cancelLongPress();
            if (live) {
              longPressedRef.current = true;
              onOpenActions();
            }
          }}
          onClick={() => {
            if (longPressedRef.current) {
              longPressedRef.current = false;
              return;
            }
            onToggle();
          }}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg text-left select-none [-webkit-touch-callout:none] outline-none hover:text-foreground/80 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <StoreIconBadge className="size-5" />
            <span className="lettering truncate text-lg">
              {store.name} ({itemCount})
            </span>
          </span>
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center text-muted-foreground"
          >
            <ChevronRight
              className={cn(
                "size-5 transition-transform",
                expanded && "rotate-90",
              )}
            />
          </span>
        </button>
      </h3>
      <button
        type="button"
        disabled={!live}
        aria-label={m.stores.actionsFor(store.name)}
        onClick={onOpenActions}
        className="sr-only focus:not-sr-only focus:inline-flex focus:h-9 focus:shrink-0 focus:items-center focus:rounded-full focus:bg-muted focus:px-3 focus:text-xs focus:font-medium focus:text-foreground focus:ring-3 focus:ring-ring/50 focus:outline-none"
      >
        {m.stores.actionsFor(store.name)}
      </button>
    </div>
  );
}

function NewStoreTarget({
  dragging,
  disabled,
  onClick,
}: {
  dragging: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: NEW_STORE_DROP_ID });
  return (
    <button
      ref={setNodeRef}
      type="button"
      disabled={disabled}
      data-empty-store-drop={m.stores.newStore}
      onClick={onClick}
      className={cn(
        "flex w-full items-center justify-between gap-3 rounded-3xl border-dashed px-4 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
        dragging ? "min-h-14 border-2 py-3" : "min-h-12 border py-2.5",
        isOver
          ? "border-primary bg-primary/10 text-foreground"
          : dragging
            ? "border-input bg-card/60 text-muted-foreground"
            : "border-input bg-card/40 text-muted-foreground hover:border-primary/60 hover:text-foreground",
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <Plus aria-hidden="true" className="size-5 shrink-0 text-primary" />
        <span
          className={cn(
            "lettering truncate text-foreground",
            dragging ? "text-xl" : "text-lg",
          )}
        >
          {m.stores.newStore}
        </span>
      </span>
      {dragging && (
        <span className="shrink-0 text-xs font-medium">
          {m.stores.dropHint}
        </span>
      )}
    </button>
  );
}

function EmptyStoreDropZone({
  id,
  name,
  icon,
  hint,
}: {
  id: string;
  name: string;
  icon?: React.ReactNode;
  hint: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      data-empty-store-drop={name}
      className={cn(
        "flex min-h-14 items-center justify-between gap-3 rounded-3xl border-2 border-dashed px-4 py-3 transition-colors",
        isOver
          ? "border-primary bg-primary/10 text-foreground"
          : "border-input bg-card/60 text-muted-foreground",
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {icon ?? <StoreIconBadge />}
        <span className="lettering truncate text-xl text-foreground">
          {name}
        </span>
      </div>
      <span className="shrink-0 text-xs font-medium">{hint}</span>
    </div>
  );
}

function SortableItemRow({
  item,
  nextId,
}: {
  item: ListItem;
  nextId: Id<"items"> | null;
}) {
  const live = useIsLive();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item._id, disabled: !live });
  return (
    <ItemRow
      item={item}
      nextId={nextId}
      dragging={isDragging}
      // The label is the drag zone, and what the keyboard moves.
      dragZone={
        live
          ? {
              ref: setActivatorNodeRef,
              ...attributes,
              ...(listeners as React.HTMLAttributes<HTMLDivElement>),
              "aria-label": m.items.move(item.text),
              className: "cursor-grab active:cursor-grabbing",
            }
          : undefined
      }
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && "opacity-30")}
    />
  );
}

/** What follows the finger during a drag: a picture of the row, not a control. */
function DraggedRow({ item }: { item: ListItem }) {
  return (
    <div className="flex min-h-11 items-center gap-3 rounded-3xl border bg-card pr-4 pl-4 shadow-lg">
      <span
        aria-hidden="true"
        data-emoji={item.emoji}
        className="shrink-0 text-xl leading-none select-none before:content-[attr(data-emoji)]"
      />
      <span className="truncate text-[1.0625rem]">{item.text}</span>
    </div>
  );
}

/** Puts the items to do back in list order, once an item comes back. */
function setItems(
  store: OptimisticLocalStore,
  args: ListArgs,
  all: Array<ListItem>,
) {
  store.setQuery(api.items.list, args, {
    active: all.filter((i) => !i.completed).sort(byListOrder),
    completed: all.filter((i) => i.completed),
  });
}

/** How far a row slides to the left when the keyboard reaches its trash, in px. */
const REVEAL_PX = 80;
/** A finger has to travel this far before it is a swipe, in px. */
const SWIPE_SLOP_PX = 8;
/** A row slid past this share of its width is removed when let go. */
const REMOVE_SHARE = 0.4;
/** Or a flick faster than this (px per ms), once past a short distance. */
const REMOVE_FLICK = 0.6;
/** How long the row takes to leave, in ms. */
const LEAVE_MS = 160;
/** How long a checked item stays, crossed off in place, before it moves, in ms. */
const CROSS_OFF_MS = 320;

/**
 * A row that slides to the left under a finger over a red background; let go
 * past 40% of the width (or with a flick) and `onRemove` runs. Short of that,
 * the row springs back. The trash button stays behind the row for the
 * keyboard and screen readers: focusing it slides the row a little open.
 */
function SwipeRow({
  as: Tag = "li",
  ref,
  style,
  className,
  innerClassName,
  surface = "bg-card",
  idleSurface,
  dragging = false,
  draggable = false,
  removeLabel,
  onRemove,
  children,
}: {
  as?: "li" | "div";
  ref?: React.Ref<HTMLElement>;
  style?: React.CSSProperties;
  className?: string;
  /** Padding of the sliding part. */
  innerClassName?: string;
  /** The row's background, which hides the trash until it slides. */
  surface?: string;
  /** Instead of `surface` while the row is at rest (the red is hidden then). */
  idleSurface?: string;
  /** The row is being dragged. */
  dragging?: boolean;
  /** A long press picks the row up. */
  draggable?: boolean;
  removeLabel: string;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  const live = useIsLive();
  const row = useRef<HTMLElement>(null);
  // While a finger drags the row, or the row leaves: how far it has slid.
  const [sliding, setSliding] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [focused, setFocused] = useState(false);
  const swipe = useRef<{
    id: number;
    x: number;
    y: number;
    swiping: boolean;
    width: number;
    last: number;
    lastTime: number;
    velocity: number;
  }>(undefined);
  const justSwiped = useRef(false);
  const onPointerDown = (event: React.PointerEvent) => {
    if (
      !live ||
      leaving ||
      swipe.current ||
      (event.pointerType === "mouse" && event.button !== 0) ||
      (event.target as Element).closest("[data-no-swipe]")
    ) {
      return;
    }
    swipe.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      swiping: false,
      width: row.current?.clientWidth ?? 0,
      last: 0,
      lastTime: event.timeStamp,
      velocity: 0,
    };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const s = swipe.current;
    if (!s || s.id !== event.pointerId) {
      return;
    }
    // Picked up for a drag: the row follows the drag, not the slide.
    if (dragging && !s.swiping) {
      swipe.current = undefined;
      return;
    }
    const dx = event.clientX - s.x;
    const dy = event.clientY - s.y;
    if (!s.swiping) {
      if (Math.abs(dx) < SWIPE_SLOP_PX && Math.abs(dy) < SWIPE_SLOP_PX) {
        return;
      }
      // Mostly up or down, the page scrolls; to the right, the row stays.
      if (Math.abs(dy) >= Math.abs(dx) || dx > 0) {
        swipe.current = undefined;
        return;
      }
      s.swiping = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const position = Math.min(0, Math.max(-s.width, dx));
    const elapsed = event.timeStamp - s.lastTime;
    if (elapsed > 0) {
      s.velocity = (position - s.last) / elapsed;
      s.last = position;
      s.lastTime = event.timeStamp;
    }
    setSliding(position);
  };
  const onPointerUp = (event: React.PointerEvent) => {
    const s = swipe.current;
    if (!s || s.id !== event.pointerId) {
      return;
    }
    swipe.current = undefined;
    if (!s.swiping) {
      return;
    }
    // The click that follows the lift must not check the item.
    justSwiped.current = true;
    setTimeout(() => (justSwiped.current = false), 0);
    const position = sliding ?? 0;
    const far =
      event.type === "pointerup" && position < -s.width * REMOVE_SHARE;
    const flick =
      event.type === "pointerup" &&
      s.velocity < -REMOVE_FLICK &&
      position < -SWIPE_SLOP_PX * 4;
    if (!far && !flick) {
      setSliding(null);
      return;
    }
    // Out of the way, then removed (the list closes the gap).
    setLeaving(true);
    setSliding(-s.width);
    setTimeout(onRemove, LEAVE_MS);
  };

  const offset = sliding ?? (focused ? -REVEAL_PX : 0);

  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        row.current = node;
        if (typeof ref === "function") {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      }}
      style={style}
      className={cn("relative overflow-hidden", className)}
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={(event) => {
          if (justSwiped.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        style={{
          transform: `translateX(${offset}px)`,
          // Under the finger: no easing, or the row lags behind it.
          transitionDuration: leaving
            ? `${LEAVE_MS}ms`
            : sliding !== null
              ? "0s"
              : undefined,
        }}
        // A long press must not select text or open the context menu.
        onContextMenu={
          draggable ? (event) => event.preventDefault() : undefined
        }
        className={cn(
          "relative z-10 flex touch-pan-y items-center motion-safe:transition-transform",
          draggable && "select-none [-webkit-touch-callout:none]",
          innerClassName,
          offset === 0 && idleSurface ? idleSurface : surface,
        )}
      >
        {children}
      </div>
      {/* The red under the row, and the trash for the keyboard. */}
      <div
        className={cn(
          "absolute inset-0 z-0 flex items-center justify-end bg-destructive text-white dark:text-neutral-900",
          // Hidden at rest, so no red fringe shows at the rounded corners.
          offset === 0 && !leaving && "pointer-events-none opacity-0",
        )}
      >
        <Button
          variant="ghost"
          aria-label={removeLabel}
          title={removeLabel}
          className="h-full rounded-none text-inherit hover:bg-transparent hover:text-inherit"
          style={{ width: REVEAL_PX }}
          disabled={!live}
          // Reached with the keyboard, the trash slides into view.
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onClick={onRemove}
        >
          <Trash2 aria-hidden="true" className="size-6" />
        </Button>
      </div>
    </Tag>
  );
}

/**
 * An item row: its label picks the row up, its round checkbox is on the right.
 * Sliding it to the left removes the item, with a toast to undo.
 */
function ItemRow({
  item,
  ref,
  style,
  className,
  nextId,
  dragging = false,
  dragZone,
  surface = "bg-card",
}: {
  item: ListItem;
  /** The row is being dragged. */
  dragging?: boolean;
  /** Makes the label the zone that picks the row up; none for a done item. */
  dragZone?: React.HTMLAttributes<HTMLDivElement> & {
    ref?: React.Ref<HTMLDivElement>;
  };
  /** The item to do that follows this one, to put it back before it. */
  nextId?: Id<"items"> | null;
  ref?: React.Ref<HTMLLIElement>;
  style?: React.CSSProperties;
  className?: string;
  /** The row's background, which hides the trash until it slides. */
  surface?: string;
}) {
  const args = { groupId: item.groupId };
  const emoji = item.emoji;
  const live = useIsLive();
  const setCompleted = useMutation(api.items.setCompleted).withOptimisticUpdate(
    (store, { itemId, completed }) => {
      const current = store.getQuery(api.items.list, args);
      if (!current) {
        return;
      }
      const all = [...current.active, ...current.completed];
      setItems(
        store,
        args,
        all.map((i) => (i._id === itemId ? { ...i, completed } : i)),
      );
    },
  );
  const remove = useMutation(api.items.remove).withOptimisticUpdate(
    (store, { itemId }) => {
      const current = store.getQuery(api.items.list, args);
      if (!current) {
        return;
      }
      store.setQuery(api.items.list, args, {
        active: current.active.filter((i) => i._id !== itemId),
        completed: current.completed.filter((i) => i._id !== itemId),
      });
    },
  );

  const addItem = useMutation(api.items.add);
  const moveItem = useMutation(api.items.move);

  /** Removes the item, and offers to put it back where it was. */
  const removeWithUndo = () => {
    const { text, completed, storeId } = item;
    void remove({ itemId: item._id })
      .then(() => {
        // The toast stays while it slides away: a second tap must not add
        // the item a second time.
        let restored = false;
        const toastId = toast.add({
          title: m.items.removed(text),
          timeout: 6000,
          actionProps: {
            children: m.items.undo,
            onClick: () => {
              if (restored) return;
              restored = true;
              toast.close(toastId);
              // Back before the item that followed it, if that one is still
              // there; otherwise at the end of its store.
              void addItem({ groupId: item.groupId, text, storeId })
                .then(async (itemId) => {
                  if (completed) {
                    await setCompleted({ itemId, completed: true });
                  } else if (nextId !== undefined) {
                    await moveItem({
                      itemId,
                      beforeItemId: nextId,
                      storeId: storeId ?? null,
                    }).catch(() => undefined);
                  }
                })
                .catch(notifyError);
            },
          },
        });
      })
      .catch(notifyError);
  };

  // A checked item is crossed off where it stands, then moves to the done list.
  const [crossing, setCrossing] = useState(false);
  const crossTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const check = (checked: boolean) => {
    clearTimeout(crossTimer.current);
    const motion = !window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches;
    if (checked && !item.completed && motion) {
      setCrossing(true);
      crossTimer.current = setTimeout(() => {
        setCrossing(false);
        void setCompleted({ itemId: item._id, completed: true }).catch(
          notifyError,
        );
      }, CROSS_OFF_MS);
      return;
    }
    // Checked again before the pen is lifted: the item stays.
    setCrossing(false);
    if (checked !== item.completed) {
      void setCompleted({ itemId: item._id, completed: checked }).catch(
        notifyError,
      );
    }
  };

  return (
    <SwipeRow
      ref={ref}
      style={style}
      className={className}
      innerClassName="pl-4 pr-1"
      surface={surface}
      dragging={dragging}
      draggable={dragZone !== undefined}
      removeLabel={m.items.remove(item.text)}
      onRemove={removeWithUndo}
    >
      <div
        {...dragZone}
        className={cn(
          "flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          dragZone?.className,
        )}
      >
        <span
          aria-hidden="true"
          data-emoji={emoji}
          className="shrink-0 text-xl leading-none select-none before:content-[attr(data-emoji)]"
        />
        <span
          className={
            item.completed || crossing
              ? "crossed-off truncate text-[1.0625rem] text-muted-foreground"
              : "truncate text-[1.0625rem]"
          }
        >
          {item.text}
        </span>
      </div>
      <label
        className={cn(
          "flex size-11 shrink-0 items-center justify-center",
          live && "cursor-pointer",
        )}
      >
        <Checkbox
          className="size-5 rounded-full border-2"
          aria-label={item.text}
          checked={item.completed || crossing}
          disabled={!live}
          onCheckedChange={check}
        />
      </label>
    </SwipeRow>
  );
}
