import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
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
  Check,
  ChevronRight,
  CircleCheck,
  Pencil,
  Plus,
  ShoppingBasket,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { api } from "#convex/_generated/api";
import { setLastCheckedStore } from "#/features/expenses/last-checked-store";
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
import { DROP_BLOCK, hiddenBlockFirst } from "./drop-target";
import { EmojiPicker, GuestEmojiButton } from "./emoji-picker";
import { CreateStoreForItemDialog } from "./store-manager";
import type { StoreEntry } from "./store-manager";
import { SwipeRow } from "./swipe-row";

/**
 * The group's shared checklist. Every member sees changes in real time;
 * toggles and deletions are applied optimistically.
 */
export function ItemList({ groupId }: { groupId: Id<"groups"> }) {
  const items = useCachedQuery(api.items.list, { groupId });
  const stores = useCachedQuery(api.stores.list, { groupId }) ?? [];
  const clearCompleted = useMutation(api.items.clearCompleted);
  const [showCompleted, setShowCompleted] = useShowCompleted();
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
        // One item tall, so checking the last item moves nothing below.
        <p className="flex min-h-14 items-center gap-4 rounded-3xl border border-dashed border-input box-content pl-5 text-[1.0625rem] text-muted-foreground">
          <ShoppingBasket aria-hidden="true" className="size-6 shrink-0" />
          {m.items.empty}
        </p>
      ) : (
        <ActiveItems groupId={groupId} items={items.active} stores={stores} />
      )}

      {items.completed.length > 0 && (
        // Done items: same quiet title as a store, but a dashed card left
        // on the page, with a check in front, so it never reads as a store.
        // Its title is no button, so the slot marks the card as a control for
        // the page's background, which must not drop produce under a tap.
        <section
          data-slot="completed-items"
          aria-labelledby="completed-heading"
          className="overflow-hidden rounded-3xl border border-dashed border-input"
        >
          <div
            className={cn(
              "flex items-center pr-1 pl-4",
              showCompleted && "border-b border-dashed border-input",
            )}
          >
            <h3
              id="completed-heading"
              onClick={() => setShowCompleted(!showCompleted)}
              className="group flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 select-none"
            >
              <CircleCheck
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
              />
              <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold tracking-wider text-muted-foreground uppercase group-hover:text-foreground">
                {m.items.completedLabel}
              </span>
              <span className="sr-only">{` (${items.completed.length})`}</span>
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
            {/* After the trash, so the count lines up with those of stores. */}
            <span
              aria-hidden="true"
              data-count={items.completed.length}
              onClick={() => setShowCompleted(!showCompleted)}
              className="min-w-6 shrink-0 cursor-pointer rounded-full bg-tint px-2 py-0.5 text-center text-xs font-semibold text-muted-foreground tabular-nums select-none before:content-[attr(data-count)]"
            />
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
          <ul
            id="completed-items"
            hidden={!showCompleted}
            className="divide-y divide-dashed"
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
 * keeps the focus (and the phone keyboard) for the next. Suggests common
 * items and items often bought together with those already on the list:
 * below the field, or above it (`suggestionsAbove`) so that, in a bottom
 * sheet, the field stays right on top of the phone keyboard.
 */
export function AddItemForm({
  groupId,
  autoFocus = false,
  suggestionsAbove = false,
}: {
  groupId: Id<"groups">;
  autoFocus?: boolean;
  suggestionsAbove?: boolean;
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
    limit: 30,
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
      .slice(0, 30);
  const hasPaired = visibleSuggestions.some((s) => s.reason === "paired");

  // The suggestions fill exactly three rows: the box has that fixed height,
  // and the chips that wrap onto a fourth row are hidden (and so leave the tab
  // order) instead of scrolling.
  const chipsBox = useRef<HTMLDivElement>(null);
  const [fitCount, setFitCount] = useState(Infinity);
  useLayoutEffect(() => {
    const box = chipsBox.current;
    if (!box) {
      return;
    }
    const measure = () => {
      const fitting = Array.from(box.children).filter(
        (chip) =>
          chip instanceof HTMLElement &&
          chip.offsetTop + chip.offsetHeight <= box.clientHeight,
      ).length;
      setFitCount(fitting);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [visibleSuggestions]);

  const suggestionsNode = visibleSuggestions.length > 0 && (
    <section
      aria-label={m.items.suggestions.heading}
      className="flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-medium">{m.items.suggestions.heading}</span>
        {hasPaired && (
          <span className="inline-flex items-center gap-1">
            <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
            {m.items.suggestions.pairedHint}
          </span>
        )}
      </div>
      <div
        ref={chipsBox}
        // Room around the chips for their focus ring.
        className="relative -m-1 flex h-[8.25rem] flex-wrap content-start gap-2 overflow-hidden p-1"
      >
        {visibleSuggestions.map((suggestion, index) => {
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
                "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                paired
                  ? "border-primary/40 bg-secondary font-medium text-secondary-foreground hover:bg-secondary/80"
                  : "border-border bg-card text-foreground hover:bg-accent",
                index >= fitCount && "invisible",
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
  );

  const formNode = (
    <form onSubmit={(event) => void onSubmit(event)} className="flex gap-2">
      <Label htmlFor="new-item" className="sr-only">
        {m.items.addLabel}
      </Label>
      <Input
        ref={input}
        id="new-item"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={m.items.placeholder}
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
  );

  return (
    <div className="flex flex-col gap-3">
      {suggestionsAbove && suggestionsNode}
      {formNode}
      {!suggestionsAbove && suggestionsNode}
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

/** Done order: most recently checked first; legacy items without a timestamp last. */
function byCompletedAt(a: ListItem, b: ListItem) {
  const timeA = a.completedAt ?? Number.NEGATIVE_INFINITY;
  const timeB = b.completedAt ?? Number.NEGATIVE_INFINITY;
  if (timeA !== timeB) {
    return timeA > timeB ? -1 : 1;
  }
  return b._creationTime - a._creationTime;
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
  // Over a drop zone or a folded store, the preview keeps the item where it
  // was: its card must then not look like the target.
  const [overStoreDrop, setOverStoreDrop] = useState(false);
  const [collapsedStores, toggleStore] = useCollapsedStores();
  const [pendingNewStoreItem, setPendingNewStoreItem] = useState<{
    id: Id<"items">;
    text: string;
  } | null>(null);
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
    setOverStoreDrop(false);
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
    const onStoreDrop = over !== null && parseStoreDrop(over.id) !== null;
    setOverStoreDrop(onStoreDrop);
    if (!over || onStoreDrop) {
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
          setPendingNewStoreItem({ id: dragged._id, text: dragged.text });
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
      collisionDetection={hiddenBlockFirst}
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
      <div className="flex flex-col gap-3 sm:gap-4">
        {showUnstoredList && (
          <DroppableSortableList
            containerKey={UNSTORED_KEY}
            items={displayUnstored}
            highlighted={
              !overStoreDrop &&
              dragPreview !== null &&
              currentDragContainer === UNSTORED_KEY &&
              dragPreview.sourceContainer !== UNSTORED_KEY
            }
            nextIds={nextIds}
          />
        )}

        {displayStores.map(({ store, items: storeItems }) => {
          const listId = `store-items-${store._id}`;
          const expanded = !collapsedStores.has(store._id);
          return (
            <StoreSection
              key={store._id}
              storeId={store._id}
              name={store.name}
              count={storeItems.length}
              listId={listId}
              expanded={expanded}
              onToggle={() => toggleStore(store._id)}
              dropEnabled={activeDragId !== null && !expanded}
              highlighted={
                !overStoreDrop &&
                dragPreview !== null &&
                currentDragContainer === store._id &&
                dragPreview.sourceContainer !== store._id
              }
            >
              <DroppableSortableList
                id={listId}
                containerKey={store._id}
                storeName={store.name}
                items={storeItems}
                hidden={!expanded}
                bare
                nextIds={nextIds}
              />
            </StoreSection>
          );
        })}

        {activeDragId !== null && (
          <div className="flex flex-col gap-2 pt-1 animate-in fade-in-0 slide-in-from-bottom-2 duration-150">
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
            <EmptyStoreDropZone
              id={NEW_STORE_DROP_ID}
              name={m.stores.newStore}
              icon={
                <Plus
                  aria-hidden="true"
                  className="size-4 shrink-0 text-primary"
                />
              }
              hint={m.stores.dropHint}
            />
          </div>
        )}
      </div>
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {draggedItem ? <DraggedRow item={draggedItem} /> : null}
        </DragOverlay>,
        document.body,
      )}
      <CreateStoreForItemDialog
        itemText={pendingNewStoreItem?.text ?? ""}
        existingNames={stores.map((s) => s.name)}
        open={pendingNewStoreItem !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingNewStoreItem(null);
          }
        }}
        onConfirm={async (storeName, emoji) => {
          if (!pendingNewStoreItem) {
            return;
          }
          try {
            const storeId = await createStore({
              groupId,
              name: storeName,
              emoji,
            });
            await move({
              itemId: pendingNewStoreItem.id,
              beforeItemId: null,
              storeId,
            });
            notifySuccess(m.stores.created(storeName));
          } catch (error) {
            notifyError(error);
          }
        }}
      />
    </DndContext>
  );
}

/**
 * A store is one card: a quiet title on a tinted band, its items below.
 * Folded, the card is only its title, which then takes the drop of an item.
 */
function StoreSection({
  storeId,
  name,
  count,
  listId,
  expanded,
  onToggle,
  dropEnabled,
  highlighted,
  children,
}: {
  storeId: Id<"stores">;
  name: string;
  count: number;
  listId: string;
  expanded: boolean;
  onToggle: () => void;
  dropEnabled: boolean;
  highlighted: boolean;
  children: React.ReactNode;
}) {
  const headingId = `store-heading-${storeId}`;
  const label = `${name} (${count})`;
  const { setNodeRef, isOver } = useDroppable({
    id: storeDropId(storeId),
    disabled: !dropEnabled,
  });
  return (
    <section
      {...DROP_BLOCK}
      aria-labelledby={headingId}
      className={cn(
        "overflow-hidden rounded-3xl border bg-card transition-colors",
        (highlighted || dropEnabled) && "ring-2 ring-primary/20",
        (highlighted || isOver) && "border-primary",
      )}
    >
      <div
        ref={setNodeRef}
        data-collapsed-store-drop={dropEnabled ? label : undefined}
        className={cn(
          "flex items-center bg-tint pr-1 pl-4 transition-colors",
          expanded && "border-b",
          isOver && "bg-primary/10",
        )}
      >
        <h3 id={headingId} className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={onToggle}
            className="group flex min-h-11 w-full items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold tracking-wider text-muted-foreground uppercase group-hover:text-foreground">
              {name}
            </span>
            {/* Read as "(n)", shown as a small pill. */}
            <span className="sr-only">{` (${count})`}</span>
            <span
              aria-hidden="true"
              data-count={count}
              className="min-w-6 shrink-0 rounded-full bg-card px-2 py-0.5 text-center text-xs font-semibold text-muted-foreground tabular-nums before:content-[attr(data-count)]"
            />
            <span
              aria-hidden="true"
              className="-ml-2 flex size-11 shrink-0 items-center justify-center text-muted-foreground"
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
      </div>
      {children}
    </section>
  );
}

function DroppableSortableList({
  id,
  containerKey,
  storeName,
  items,
  hidden = false,
  highlighted = false,
  bare = false,
  nextIds,
}: {
  id?: string;
  containerKey: ContainerKey;
  storeName?: string;
  items: Array<ListItem>;
  hidden?: boolean;
  highlighted?: boolean;
  /** Inside a store's card, which draws the frame. */
  bare?: boolean;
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
        // A store's list is part of its card.
        {...(!bare && DROP_BLOCK)}
        id={id}
        hidden={hidden}
        className={cn(
          "min-h-14 divide-y divide-dashed",
          !bare &&
            "overflow-hidden rounded-3xl border bg-card transition-colors",
          highlighted && "border-primary ring-2 ring-primary/20",
        )}
      >
        {items.map((item) => (
          <SortableItemRow
            key={item._id}
            item={item}
            storeName={storeName}
            nextId={nextIds.get(item._id) ?? null}
          />
        ))}
      </ul>
    </SortableContext>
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
      {...DROP_BLOCK}
      data-empty-store-drop={name}
      className={cn(
        "flex min-h-12 items-center justify-between gap-3 rounded-3xl border-2 border-dashed px-4 transition-colors",
        isOver
          ? "border-primary bg-primary/10 text-foreground"
          : "border-input text-muted-foreground",
      )}
    >
      {/* Quiet like a store's title: no emoji, small capitals. */}
      <div className="flex min-w-0 items-center gap-2">
        {icon}
        <span className="truncate text-[0.8125rem] font-semibold tracking-wider uppercase">
          {name}
        </span>
      </div>
      <span className="shrink-0 text-xs font-medium">{hint}</span>
    </div>
  );
}

function SortableItemRow({
  item,
  storeName,
  nextId,
}: {
  item: ListItem;
  storeName?: string;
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
      storeName={storeName}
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
    <div className="flex min-h-14 items-center gap-3 rounded-3xl border bg-card py-2 pr-4 pl-4 shadow-lg">
      <span
        aria-hidden="true"
        data-emoji={item.emoji}
        className="shrink-0 text-xl leading-none select-none before:content-[attr(data-emoji)]"
      />
      <span className="truncate text-[1.0625rem]">{item.text}</span>
    </div>
  );
}

/** Keeps both lists in server order during optimistic updates. */
function setItems(
  store: OptimisticLocalStore,
  args: ListArgs,
  all: Array<ListItem>,
) {
  store.setQuery(api.items.list, args, {
    active: all.filter((i) => !i.completed).sort(byListOrder),
    completed: all.filter((i) => i.completed).sort(byCompletedAt),
  });
}

/** How long a checked item stays, crossed off in place, before it moves, in ms. */
const CROSS_OFF_MS = 320;

/**
 * An item row: its label picks the row up, its round checkbox is on the right.
 * Tapping its name offers to rename or remove it; sliding it to the left
 * removes it, with a toast to undo, and to the right renames it in place.
 */
function ItemRow({
  item,
  storeName,
  ref,
  style,
  className,
  nextId,
  dragging = false,
  dragZone,
  surface = "bg-card",
}: {
  item: ListItem;
  storeName?: string;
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
      const latestCompletedAt = current.completed.reduce(
        (max, i) => Math.max(max, i.completedAt ?? 0),
        0,
      );
      const completedAt = completed
        ? Math.max(Date.now(), latestCompletedAt + 1)
        : undefined;
      setItems(
        store,
        args,
        all.map((i) =>
          i._id === itemId && i.completed !== completed
            ? { ...i, completed, completedAt }
            : i,
        ),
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
  const setEmoji = useMutation(api.emojiCatalog.setEmoji);
  const rename = useMutation(api.items.rename).withOptimisticUpdate(
    (store, { itemId, text }) => {
      const current = store.getQuery(api.items.list, args);
      if (!current) {
        return;
      }
      const renamed = (i: ListItem) => (i._id === itemId ? { ...i, text } : i);
      store.setQuery(api.items.list, args, {
        active: current.active.map(renamed),
        completed: current.completed.map(renamed),
      });
    },
  );
  // The name being typed while the row is being renamed.
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;
  // A tap on the name offers what can be done with the item.
  const [menuOpen, setMenuOpen] = useState(false);
  const name = useRef<HTMLSpanElement>(null);
  // Renaming: the closing menu must leave the focus to the field.
  const renaming = useRef(false);
  const openMenu = () => {
    renaming.current = false;
    setMenuOpen(true);
  };
  // Set at once when the field closes: a late blur must not save again.
  const open = useRef(false);
  const startEdit = () => {
    open.current = true;
    setDraft(item.text);
  };
  // Back on the label once the field closes, for the keyboard.
  const label = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  useLayoutEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false;
      label.current?.focus();
    }
  }, [editing]);
  const closeEditor = (focusLabel = true) => {
    open.current = false;
    refocus.current = focusLabel;
    setDraft(null);
  };
  const saveName = (focusLabel = true) => {
    const text = draft?.trim();
    if (!open.current || !text) {
      return;
    }
    closeEditor(focusLabel);
    if (text !== item.text) {
      void rename({ itemId: item._id, text }).catch(notifyError);
    }
  };
  // Guests can use the list but not change its emojis.
  const me = useCachedQuery(api.users.me);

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
    if (checked && !item.completed) {
      setLastCheckedStore(
        item.groupId,
        item.storeId && storeName ? { storeId: item.storeId, storeName } : null,
      );
    }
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
      draggable={dragZone !== undefined && !editing}
      disabled={editing}
      removeLabel={m.items.remove(item.text)}
      onRemove={removeWithUndo}
      editLabel={m.items.rename(item.text)}
      onEdit={startEdit}
    >
      {/* Outside the drag zone: a tap changes the emoji, a long press on the
          label moves the row. */}
      {me?.kind === "guest" ? (
        <GuestEmojiButton
          itemText={item.text}
          emoji={emoji}
          disabled={!live}
          className="-ml-2 mr-1 h-11 px-2"
        />
      ) : (
        <EmojiPicker
          itemText={item.text}
          emoji={emoji}
          disabled={!live || me === undefined}
          triggerClassName="-ml-2 mr-1 h-11 px-2"
          onSelect={(next) => {
            void setEmoji({
              groupId: item.groupId,
              label: item.text,
              emoji: next,
            }).catch(notifyError);
          }}
        />
      )}
      {editing ? (
        <form
          data-no-swipe=""
          onSubmit={(event) => {
            event.preventDefault();
            saveName();
          }}
          // Tapping elsewhere saves, so a stray tap leaves nothing open.
          onBlur={(event) => {
            if (event.currentTarget.contains(event.relatedTarget)) {
              return;
            }
            if (live && draft.trim()) {
              saveName(false);
            } else if (open.current) {
              closeEditor(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              closeEditor();
            }
          }}
          className="flex min-h-14 min-w-0 flex-1 items-center gap-1 py-2 pr-1"
        >
          <Label htmlFor={`rename-${item._id}`} className="sr-only">
            {m.items.renameLabel}
          </Label>
          <Input
            id={`rename-${item._id}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={200}
            autoComplete="off"
            enterKeyHint="done"
            autoFocus
            className="h-10 min-w-0 flex-1 text-[1.0625rem]"
          />
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            aria-label={m.common.save}
            disabled={!live || !draft.trim()}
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
            className="size-11 shrink-0 text-muted-foreground"
            aria-label={m.common.cancel}
            onPointerDown={(event) => event.preventDefault()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => closeEditor()}
          >
            <X aria-hidden="true" />
          </Button>
        </form>
      ) : (
        <>
          <div
            {...dragZone}
            ref={(node) => {
              label.current = node;
              const zoneRef = dragZone?.ref;
              if (typeof zoneRef === "function") {
                zoneRef(node);
              }
            }}
            tabIndex={dragZone?.tabIndex ?? -1}
            className={cn(
              "flex min-h-14 min-w-0 flex-1 items-center rounded-lg py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              dragZone?.className,
            )}
          >
            {/* A tap opens the menu. On its own element, not the button that
                moves: a screen reader activating "Move" must not open it. */}
            <span
              ref={name}
              onClick={live ? openMenu : undefined}
              className="flex min-w-0 flex-1 items-center self-stretch"
            >
              <span
                className={
                  item.completed || crossing
                    ? "crossed-off truncate text-[1.0625rem] text-muted-foreground"
                    : "truncate text-[1.0625rem]"
                }
              >
                {item.text}
              </span>
            </span>
          </div>
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuContent
              anchor={name}
              aria-label={m.items.actions(item.text)}
              finalFocus={() => !renaming.current}
              className="w-48 rounded-2xl"
            >
              <DropdownMenuItem
                className="min-h-12 gap-3 rounded-xl px-3 text-base"
                onClick={() => {
                  renaming.current = true;
                  startEdit();
                }}
              >
                <Pencil aria-hidden="true" />
                {m.items.renameAction}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                className="min-h-12 gap-3 rounded-xl px-3 text-base"
                onClick={removeWithUndo}
              >
                <Trash2 aria-hidden="true" />
                {m.items.removeAction}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <label
            className={cn(
              "flex size-12 shrink-0 items-center justify-center",
              live && "cursor-pointer",
            )}
          >
            <Checkbox
              className="size-6 rounded-full border-2"
              aria-label={item.text}
              checked={item.completed || crossing}
              disabled={!live}
              onCheckedChange={check}
            />
          </label>
        </>
      )}
    </SwipeRow>
  );
}
