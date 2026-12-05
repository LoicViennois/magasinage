import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type {
  CollisionDetection,
  DragEndEvent,
  DragStartEvent,
  Modifier,
  UniqueIdentifier,
} from "@dnd-kit/core";
import type { SortingStrategy } from "@dnd-kit/sortable";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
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
  Store,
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { toast } from "#/components/ui/toast";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/i18n";
import { notifyError } from "#/lib/notify";

/**
 * The group's shared checklist. Every member sees changes in real time;
 * toggles and deletions are applied optimistically.
 */
export function ItemList({ groupId }: { groupId: Id<"groups"> }) {
  const items = useCachedQuery(api.items.list, { groupId });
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
      className={isPhone ? "flex flex-col gap-6 pb-20" : "flex flex-col gap-6"}
    >
      {/* A phone adds from the group page's round button. */}
      {!isPhone && <AddItemForm groupId={groupId} />}

      {items.active.every(isStore) ? (
        // One item tall, so checking the last item moves nothing below.
        <p className="flex min-h-11 items-center gap-4 rounded-3xl border border-dashed border-input box-content pl-5 text-[1.0625rem] text-muted-foreground">
          <ShoppingBasket aria-hidden="true" className="size-6 shrink-0" />
          {m.items.empty}
        </p>
      ) : (
        <ActiveItems groupId={groupId} items={items.active} />
      )}

      {items.completed.length > 0 && (
        <section aria-labelledby="completed-heading" className="space-y-3">
          <div className="flex items-center gap-1 pr-[calc(0.25rem+1px)] pl-[calc(1rem+1px)]">
            <h3
              id="completed-heading"
              className="flex min-h-11 min-w-0 flex-1 items-center gap-2"
            >
              <CircleCheck aria-hidden="true" className="size-5 shrink-0" />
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
            {/* The same button as the stores' chevron. */}
            <Button
              variant="ghost"
              size="icon"
              aria-expanded={showCompleted}
              aria-controls="completed-items"
              aria-label={m.items.completedHeading(items.completed.length)}
              onClick={() => setShowCompleted(!showCompleted)}
              className="size-11 text-muted-foreground"
            >
              <ChevronRight
                aria-hidden="true"
                className={cn(
                  "size-5 transition-transform",
                  showCompleted && "rotate-90",
                )}
              />
            </Button>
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

/**
 * Rows stay in place during a drag, since sliding them across the store
 * cards looks broken: a line shows where the row will land instead.
 */
const stayInPlace: SortingStrategy = () => null;

/** Where the dragged row would land, shown on the row it is over. */
function dropLine(
  sortable: {
    active: {
      id: UniqueIdentifier;
      data: { current?: Record<string, unknown> };
    } | null;
    over: { id: UniqueIdentifier } | null;
    index: number;
    activeIndex: number;
  },
  id: UniqueIdentifier,
) {
  const { active, over, index, activeIndex } = sortable;
  // A store lands before another store: its marker is on the store's section.
  if (!active || active.data.current?.store || active.id === id) {
    return undefined;
  }
  if (over?.id !== id) {
    return undefined;
  }
  return cn(
    "relative before:absolute before:inset-x-4 before:z-10 before:h-0.5 before:rounded-full before:bg-primary",
    activeIndex < index ? "before:-bottom-px" : "before:-top-px",
  );
}

/** A line in the gap above or below a store's section: where a store lands. */
function sectionMarker(side: "before" | "after" | undefined) {
  if (!side) {
    return undefined;
  }
  const edge = side === "before" ? "before" : "after";
  return `relative ${edge}:absolute ${edge}:inset-x-4 ${edge}:h-0.5 ${edge}:rounded-full ${edge}:bg-primary ${
    side === "before" ? "before:-top-2.5" : "after:-bottom-2.5"
  }`;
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

const TARGET_PREFIX = "store-target:";
const NEW_STORE = `${TARGET_PREFIX}new`;
const isTarget = (id: UniqueIdentifier) => String(id).startsWith(TARGET_PREFIX);

/**
 * The finger decides when it is over a store target; otherwise (and for the
 * keyboard) the closest row wins.
 */
const collisions: CollisionDetection = (args) => {
  const targets = args.droppableContainers.filter((c) => isTarget(c.id));
  if (args.pointerCoordinates) {
    const hit = pointerWithin({ ...args, droppableContainers: targets });
    if (hit.length > 0) {
      return hit;
    }
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (c) => !isTarget(c.id),
      ),
    });
  }
  return closestCenter(args);
};

/**
 * The items to do, in the group's shared order. A finger drags a row after
 * resting on its label for a moment (with a buzz); moving sooner scrolls the
 * page or slides the row away. The keyboard moves a row from its label.
 */
function ActiveItems({
  groupId,
  items,
}: {
  groupId: Id<"groups">;
  items: Array<ListItem>;
}) {
  const args = { groupId };
  const move = useMutation(api.items.move).withOptimisticUpdate(
    (store, { itemId, beforeItemId }) => {
      const current = store.getQuery(api.items.list, args);
      if (!current) {
        return;
      }
      const start = current.active.findIndex((i) => i._id === itemId);
      if (start === -1) {
        return;
      }
      // A store carries its items along (spec MAG-002).
      const end = isStore(current.active[start])
        ? blockEnd(current.active, start)
        : start + 1;
      const moved = current.active.slice(start, end);
      const others = [
        ...current.active.slice(0, start),
        ...current.active.slice(end),
      ];
      const index =
        beforeItemId === null
          ? others.length
          : others.findIndex((i) => i._id === beforeItemId);
      if (index === -1) {
        return;
      }
      others.splice(index, 0, ...moved);
      store.setQuery(api.items.list, args, { ...current, active: others });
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
  const [collapsed, toggleStore] = useCollapsedStores();
  // The head of the list (items before any store), then one group per store.
  const head: Array<ListItem> = [];
  const allGroups: Array<{ store: ListItem; items: Array<ListItem> }> = [];
  for (const item of items) {
    if (isStore(item)) {
      allGroups.push({ store: item, items: [] });
    } else {
      (allGroups.at(-1)?.items ?? head).push(item);
    }
  }
  // A store without items is not shown: it only appears as a drop target.
  const groups = allGroups.filter((g) => g.items.length > 0);
  const stores = items.filter(isStore);
  const [filing, setFiling] = useState<Id<"items"> | null>(null);
  // Only the rows on screen take part in a drag: a folded store's items
  // stay at the end of their store.
  const ids = [
    ...head,
    ...groups.flatMap((g) =>
      collapsed.has(g.store._id) ? [g.store] : [g.store, ...g.items],
    ),
  ].map((i) => i._id);
  const shown = new Set<UniqueIdentifier>(ids);
  // The row that follows each one, to put a removed item back before it.
  const nextIds = new Map(
    items.map((i, at) => [i._id, items[at + 1]?._id ?? null]),
  );
  const storeIds = new Set(stores.map((i) => i._id));
  const textOf = (id: UniqueIdentifier) =>
    items.find((i) => i._id === id)?.text ?? "";
  const targetName = (id: UniqueIdentifier) =>
    id === NEW_STORE
      ? m.items.stores.newTarget
      : textOf(String(id).slice(TARGET_PREFIX.length));
  const positionOf = (id: UniqueIdentifier | undefined) =>
    id === undefined ? 0 : ids.indexOf(id as Id<"items">) + 1;

  // The row under the finger, drawn above everything (no card clips it)
  // while its place in the list stays marked.
  const [draggedId, setDraggedId] = useState<UniqueIdentifier | null>(null);
  const dragged = items.find((i) => i._id === draggedId);
  const [overId, setOverId] = useState<UniqueIdentifier | null>(null);
  const onDragStart = ({ active }: DragStartEvent) => setDraggedId(active.id);
  const stopDragging = () => {
    setDraggedId(null);
    setOverId(null);
  };

  // A store lands before a store, at the very top (taking the items that
  // have no store) or at the end: whatever row it is over stands for the
  // store it belongs to, and the items on top stand for the top.
  const headIds = new Set<UniqueIdentifier>(head.map((i) => i._id));
  const ownerOf = new Map<UniqueIdentifier, Id<"items">>();
  for (const group of groups) {
    ownerOf.set(group.store._id, group.store._id);
    for (const item of group.items) {
      ownerOf.set(item._id, group.store._id);
    }
  }
  const storeDrop = (
    activeId: UniqueIdentifier,
    over: UniqueIdentifier | null,
  ) => {
    if (over === null || !storeIds.has(activeId as Id<"items">)) {
      return undefined;
    }
    if (headIds.has(over)) {
      return { top: true as const };
    }
    const owner = ownerOf.get(over);
    if (owner === undefined || owner === activeId) {
      return undefined;
    }
    const before =
      ids.indexOf(over as Id<"items">) < ids.indexOf(activeId as Id<"items">);
    return {
      store: owner,
      side: before ? ("before" as const) : ("after" as const),
    };
  };
  const itemDragged = dragged !== undefined && !isStore(dragged);
  const storeLanding =
    draggedId === null ? undefined : storeDrop(draggedId, overId);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    stopDragging();
    if (!over || active.id === over.id) {
      return;
    }
    if (storeIds.has(active.id as Id<"items">)) {
      const landing = storeDrop(active.id, over.id);
      if (!landing) {
        return;
      }
      let beforeItemId: Id<"items"> | null;
      if ("top" in landing) {
        beforeItemId = head[0]._id;
      } else {
        const at = groups.findIndex((g) => g.store._id === landing.store);
        beforeItemId =
          landing.side === "before"
            ? landing.store
            : (groups[at + 1]?.store._id ?? null);
      }
      void move({
        itemId: active.id as Id<"items">,
        beforeItemId,
      }).catch(notifyError);
      return;
    }
    const itemId = active.id as Id<"items">;
    if (isTarget(over.id)) {
      if (over.id === NEW_STORE) {
        setFiling(itemId);
        return;
      }
      // At the end of the store: before the next store, hidden or not.
      const at = items.findIndex((i) => `${TARGET_PREFIX}${i._id}` === over.id);
      const next = items.slice(at + 1).find(isStore);
      void move({ itemId, beforeItemId: next?._id ?? null }).catch(notifyError);
      return;
    }
    // Landing after a row: before the next row on screen, or before a
    // store hidden for having no items.
    let beforeItemId: Id<"items"> | null = null;
    if (ids.indexOf(over.id as Id<"items">) < ids.indexOf(itemId)) {
      beforeItemId = over.id as Id<"items">;
    } else {
      const at = items.findIndex((i) => i._id === over.id);
      const next = items
        .slice(at + 1)
        .find((i) => i._id !== itemId && (shown.has(i._id) || isStore(i)));
      beforeItemId = next?._id ?? null;
    }
    void move({ itemId, beforeItemId }).catch(notifyError);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisions}
      modifiers={itemDragged ? undefined : [verticalOnly]}
      autoScroll={verticalAutoScroll}
      onDragStart={(event) => {
        buzz();
        onDragStart(event);
      }}
      onDragOver={({ over }) => setOverId(over?.id ?? null)}
      onDragEnd={onDragEnd}
      onDragCancel={stopDragging}
      accessibility={{
        screenReaderInstructions: { draggable: m.items.moveInstructions },
        announcements: {
          onDragStart: ({ active }) => m.items.movePickedUp(textOf(active.id)),
          onDragOver: ({ active, over }) =>
            over && isTarget(over.id)
              ? m.items.stores.fileInto(textOf(active.id), targetName(over.id))
              : over
                ? m.items.moveOver(
                    textOf(active.id),
                    positionOf(over.id),
                    ids.length,
                  )
                : undefined,
          onDragEnd: ({ active, over }) =>
            over && isTarget(over.id)
              ? over.id === NEW_STORE
                ? m.items.stores.fileInto(
                    textOf(active.id),
                    targetName(over.id),
                  )
                : m.items.stores.filed(textOf(active.id), targetName(over.id))
              : over
                ? m.items.moveDropped(
                    textOf(active.id),
                    positionOf(over.id),
                    ids.length,
                  )
                : m.items.moveCancelled(textOf(active.id)),
          onDragCancel: ({ active }) =>
            m.items.moveCancelled(textOf(active.id)),
        },
      }}
    >
      <SortableContext items={ids} strategy={stayInPlace}>
        <div className="flex flex-col gap-4">
          {head.length > 0 && (
            <div
              className={cn(
                storeLanding !== undefined &&
                  "top" in storeLanding &&
                  sectionMarker("before"),
              )}
            >
              <ItemCard items={head} nextIds={nextIds} />
            </div>
          )}
          {groups.map(({ store, items: storeItems }) => {
            const open = !collapsed.has(store._id);
            return (
              <section
                key={store._id}
                aria-labelledby={`store-${store._id}`}
                className={cn(
                  "space-y-2",
                  storeLanding !== undefined &&
                    "store" in storeLanding &&
                    storeLanding.store === store._id &&
                    sectionMarker(storeLanding.side),
                )}
              >
                <SortableStoreHeader
                  store={store}
                  memberIds={storeItems.map((i) => i._id)}
                  count={storeItems.length}
                  open={open}
                  onToggle={() => toggleStore(store._id)}
                />
                {open && (
                  <ItemCard
                    id={`store-items-${store._id}`}
                    items={storeItems}
                    nextIds={nextIds}
                  />
                )}
              </section>
            );
          })}
          {itemDragged && (
            <StoreTargets
              stores={stores.filter(
                (store) => !groups.some((g) => g.store._id === store._id),
              )}
            />
          )}
        </div>
      </SortableContext>
      {/* In `body`: the phone's sliding pages use transforms, which would
          move a fixed overlay. */}
      {typeof document !== "undefined" &&
        createPortal(
          <>
            <DragOverlay
              modifiers={itemDragged ? undefined : [verticalOnly]}
              zIndex={60}
            >
              {dragged && <DraggedRow item={dragged} />}
            </DragOverlay>
          </>,
          document.body,
        )}
      {filing !== null && (
        <NewStoreDialog
          groupId={groupId}
          itemId={filing}
          itemText={textOf(filing)}
          stores={stores}
          onClose={() => setFiling(null)}
        />
      )}
    </DndContext>
  );
}

/**
 * While an item is dragged, drop targets appear right under the list: one
 * per store without items (the others are on screen) and a new store.
 */
function StoreTargets({ stores }: { stores: Array<ListItem> }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      {stores.map((store) => (
        <StoreTarget
          key={store._id}
          id={`${TARGET_PREFIX}${store._id}`}
          label={store.text}
        />
      ))}
      <StoreTarget id={NEW_STORE} label={m.items.stores.newTarget} isNew />
    </div>
  );
}

function StoreTarget({
  id,
  label,
  isNew = false,
}: {
  id: string;
  label: string;
  isNew?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      data-slot="store-target"
      className={cn(
        "flex min-h-12 min-w-0 items-center gap-2 rounded-2xl border-2 border-dashed px-4",
        isNew ? "border-primary/50" : "border-input",
        isOver && "border-solid border-primary bg-primary/10",
      )}
    >
      {isNew ? (
        <Plus className="size-5 shrink-0" />
      ) : (
        <Store className="size-5 shrink-0" />
      )}
      <span className="lettering truncate text-lg">{label}</span>
    </div>
  );
}

/** Names the store created by dropping an item on « Nouveau magasin ». */
function NewStoreDialog({
  groupId,
  itemId,
  itemText,
  stores,
  onClose,
}: {
  groupId: Id<"groups">;
  itemId: Id<"items">;
  itemText: string;
  stores: Array<ListItem>;
  onClose: () => void;
}) {
  const addStore = useMutation(api.items.addStore);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const duplicate =
    name.trim() !== "" &&
    stores.some((s) => normalizeItemName(s.text) === normalizeItemName(name));

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || duplicate) {
      return;
    }
    setPending(true);
    try {
      await addStore({ groupId, name, itemId });
      onClose();
    } catch (error) {
      notifyError(error);
      setPending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false}>
        <form
          onSubmit={(event) => void onSubmit(event)}
          className="flex flex-col gap-4"
        >
          <DialogHeader>
            <DialogTitle className="lettering text-xl">
              {m.items.stores.newTitle(itemText)}
            </DialogTitle>
          </DialogHeader>
          <Label htmlFor="new-store" className="sr-only">
            {m.items.stores.nameLabel}
          </Label>
          <Input
            id="new-store"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={m.items.stores.namePlaceholder}
            maxLength={60}
            autoComplete="off"
            autoFocus
            aria-invalid={duplicate || undefined}
            aria-describedby={duplicate ? "new-store-error" : undefined}
            className="h-12"
          />
          {duplicate && (
            <p id="new-store-error" className="text-sm text-destructive">
              {m.items.stores.duplicate}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {m.common.cancel}
            </Button>
            <Button
              type="submit"
              disabled={pending || !name.trim() || duplicate}
            >
              <Plus aria-hidden="true" />
              {m.items.stores.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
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
    ...sortable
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
      className={cn(isDragging && "opacity-30", dropLine(sortable, item._id))}
    />
  );
}

/** What follows the finger during a drag: a picture of the row, not a control. */
function DraggedRow({ item }: { item: ListItem }) {
  const store = isStore(item);
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex cursor-grabbing items-center gap-3 border bg-card pr-4 pl-4 shadow-xl",
        store ? "min-h-11 rounded-2xl" : "min-h-11 rounded-3xl",
      )}
    >
      {store ? (
        <Store className="size-5 shrink-0" />
      ) : (
        <span
          data-emoji={item.emoji}
          className="shrink-0 text-xl leading-none select-none before:content-[attr(data-emoji)]"
        />
      )}
      <span
        className={cn(
          "min-w-0 flex-1 truncate",
          store ? "lettering text-lg" : "text-[1.0625rem]",
        )}
      >
        {item.text}
      </span>
      {!store && (
        <span className="size-5 shrink-0 rounded-full border-2 border-input" />
      )}
    </div>
  );
}

function isStore(item: ListItem) {
  return item.kind === "store";
}

/** Where the items of the store at `start` end: at the next store. */
function blockEnd(items: Array<ListItem>, start: number) {
  let end = start + 1;
  while (end < items.length && !isStore(items[end])) {
    end++;
  }
  return end;
}

/** Items to do on the white sheet; a long press on a label moves one. */
function ItemCard({
  id,
  items,
  nextIds,
}: {
  id?: string;
  items: Array<ListItem>;
  nextIds: ReadonlyMap<Id<"items">, Id<"items"> | null>;
}) {
  return (
    <ul
      id={id}
      className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card"
    >
      {items.map((item) => (
        <SortableItemRow
          key={item._id}
          item={item}
          nextId={nextIds.get(item._id) ?? null}
        />
      ))}
    </ul>
  );
}

const COLLAPSED_STORES_KEY = "collapsed-stores";

/** The stores folded on this device, remembered like the done items. */
function useCollapsedStores() {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => {
    try {
      const saved: unknown = JSON.parse(
        localStorage.getItem(COLLAPSED_STORES_KEY) ?? "[]",
      );
      return new Set(
        Array.isArray(saved)
          ? saved.filter((id): id is string => typeof id === "string")
          : [],
      );
    } catch {
      return new Set();
    }
  });
  const toggle = (id: string) => {
    const next = new Set(collapsed);
    if (!next.delete(id)) {
      next.add(id);
    }
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSED_STORES_KEY, JSON.stringify([...next]));
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
  };
  return [collapsed, toggle] as const;
}

/**
 * A store's title, a row like the items: a long press on its name moves the
 * store with its items, sliding it away removes it (its items stay in the
 * list), and the chevron on the right folds its items like the done items.
 */
function SortableStoreHeader({
  store,
  memberIds,
  count,
  open,
  onToggle,
}: {
  store: ListItem;
  memberIds: Array<Id<"items">>;
  count: number;
  open: boolean;
  onToggle: () => void;
}) {
  const live = useIsLive();
  const args = { groupId: store.groupId };
  const remove = useMutation(api.items.remove).withOptimisticUpdate(
    (localStore, { itemId }) => {
      const current = localStore.getQuery(api.items.list, args);
      if (current) {
        localStore.setQuery(api.items.list, args, {
          ...current,
          active: current.active.filter((i) => i._id !== itemId),
        });
      }
    },
  );
  const addStore = useMutation(api.items.addStore);
  const moveItem = useMutation(api.items.move);

  /** Removes the store, and offers to bring it back with its items. */
  const removeWithUndo = () => {
    const { text, groupId } = store;
    void remove({ itemId: store._id })
      .then(() => {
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
              // Back at the end of the list, with the items it held.
              const [first, ...others] = memberIds;
              if (memberIds.length === 0) return;
              void addStore({ groupId, name: text, itemId: first })
                .then(async () => {
                  for (const itemId of others) {
                    await moveItem({ itemId, beforeItemId: null }).catch(
                      () => undefined,
                    );
                  }
                })
                .catch(notifyError);
            },
          },
        });
      })
      .catch(notifyError);
  };

  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
    ...sortable
  } = useSortable({ id: store._id, disabled: !live, data: { store: true } });
  return (
    <SwipeRow
      as="div"
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "rounded-2xl",
        isDragging && "opacity-30",
        dropLine(sortable, store._id),
      )}
      innerClassName="pr-[calc(0.25rem+1px)] pl-[calc(1rem+1px)]"
      surface="bg-background"
      idleSurface="bg-transparent"
      dragging={isDragging}
      draggable={live}
      removeLabel={m.items.stores.remove(store.text)}
      onRemove={removeWithUndo}
    >
      <h3 id={`store-${store._id}`} className="min-w-0 flex-1">
        <div
          ref={setActivatorNodeRef}
          {...(live
            ? {
                ...attributes,
                ...(listeners as React.HTMLAttributes<HTMLDivElement>),
                "aria-label": m.items.stores.move(store.text),
              }
            : {})}
          className={cn(
            "flex min-h-11 min-w-0 items-center gap-2 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            live && "cursor-grab active:cursor-grabbing",
          )}
        >
          <Store aria-hidden="true" className="size-5 shrink-0" />
          <span className="lettering truncate text-lg">{store.text}</span>
          <span className="shrink-0 text-sm text-muted-foreground">
            {m.items.stores.count(count)}
          </span>
        </div>
      </h3>
      <Button
        variant="ghost"
        size="icon"
        aria-expanded={open}
        aria-controls={`store-items-${store._id}`}
        aria-label={m.items.stores.toggle(store.text)}
        onClick={onToggle}
        className="size-11 text-muted-foreground"
      >
        <ChevronRight
          aria-hidden="true"
          className={cn("size-5 transition-transform", open && "rotate-90")}
        />
      </Button>
    </SwipeRow>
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
    const { text, completed } = item;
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
              // there; otherwise at the end of the list.
              void addItem({ groupId: item.groupId, text })
                .then(async (itemId) => {
                  if (completed) {
                    await setCompleted({ itemId, completed: true });
                  } else if (nextId !== undefined) {
                    await moveItem({ itemId, beforeItemId: nextId }).catch(
                      () => undefined,
                    );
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
