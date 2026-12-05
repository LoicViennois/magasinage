import { useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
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
import type { OptimisticLocalStore } from "convex/browser";
import {
  ChevronRight,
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

      {items.active.length === 0 ? (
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
          <div className="flex items-center justify-between gap-2 pl-1">
            <h3
              id="completed-heading"
              className="lettering min-w-0 flex-1 text-2xl"
            >
              <button
                type="button"
                aria-expanded={showCompleted}
                aria-controls="completed-items"
                onClick={() => setShowCompleted(!showCompleted)}
                className="-ml-1 flex w-full items-center gap-1 rounded-lg px-1 text-left outline-none hover:text-foreground/80 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <ChevronRight
                  aria-hidden="true"
                  className={cn(
                    "size-6 transition-transform",
                    showCompleted && "rotate-90",
                  )}
                />
                {m.items.completedHeading(items.completed.length)}
              </button>
            </h3>
            {/* An icon, so a tap meant to unfold the section lands on the title. */}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={m.items.clearCompleted}
              title={m.items.clearCompleted}
              className="mr-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              disabled={!live}
              onClick={() => void onClear()}
            >
              <Trash2 aria-hidden="true" />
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
      const moved = current.active.find((i) => i._id === itemId);
      if (!moved) {
        return;
      }
      const others = current.active.filter((i) => i._id !== itemId);
      const index =
        beforeItemId === null
          ? others.length
          : others.findIndex((i) => i._id === beforeItemId);
      if (index === -1) {
        return;
      }
      others.splice(index, 0, moved);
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
  const ids = items.map((i) => i._id);
  const textOf = (id: UniqueIdentifier) =>
    items.find((i) => i._id === id)?.text ?? "";
  const positionOf = (id: UniqueIdentifier | undefined) =>
    id === undefined ? 0 : ids.indexOf(id as Id<"items">) + 1;

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) {
      return;
    }
    const reordered = arrayMove(
      ids,
      ids.indexOf(active.id as Id<"items">),
      ids.indexOf(over.id as Id<"items">),
    );
    const itemId = active.id as Id<"items">;
    const beforeItemId = reordered[reordered.indexOf(itemId) + 1] ?? null;
    void move({ itemId, beforeItemId }).catch(notifyError);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[verticalOnly]}
      autoScroll={verticalAutoScroll}
      onDragStart={buzz}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: { draggable: m.items.moveInstructions },
        announcements: {
          onDragStart: ({ active }) => m.items.movePickedUp(textOf(active.id)),
          onDragOver: ({ active, over }) =>
            over
              ? m.items.moveOver(
                  textOf(active.id),
                  positionOf(over.id),
                  ids.length,
                )
              : undefined,
          onDragEnd: ({ active, over }) =>
            over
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
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
          {items.map((item, index) => (
            <SortableItemRow
              key={item._id}
              item={item}
              nextId={items[index + 1]?._id ?? null}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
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
      className={cn(isDragging && "relative z-10 bg-card shadow-lg")}
    />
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
 * An item row. Sliding it to the left with a finger follows the finger over a
 * red background; let go past 40% of the width (or with a flick) and the item
 * is removed, with a toast to undo. Short of that, the row springs back.
 * The trash button stays behind the row for the keyboard and screen readers:
 * focusing it slides the row a little open.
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

  const row = useRef<HTMLLIElement>(null);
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
    setTimeout(removeWithUndo, LEAVE_MS);
  };

  const offset = sliding ?? (focused ? -REVEAL_PX : 0);

  return (
    <li
      ref={(node) => {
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
        onContextMenu={dragZone ? (event) => event.preventDefault() : undefined}
        className={cn(
          "relative z-10 flex touch-pan-y items-center pl-4 pr-1 motion-safe:transition-transform",
          dragZone && "select-none [-webkit-touch-callout:none]",
          surface,
        )}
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
      </div>
      {/* The red under the row, and the trash for the keyboard. */}
      <div className="absolute inset-0 z-0 flex items-center justify-end bg-destructive text-white dark:text-neutral-900">
        <Button
          variant="ghost"
          aria-label={m.items.remove(item.text)}
          title={m.items.remove(item.text)}
          className="h-full rounded-none text-inherit hover:bg-transparent hover:text-inherit"
          style={{ width: REVEAL_PX }}
          disabled={!live}
          // Reached with the keyboard, the trash slides into view.
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onClick={removeWithUndo}
        >
          <Trash2 aria-hidden="true" className="size-6" />
        </Button>
      </div>
    </li>
  );
}
