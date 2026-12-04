import { useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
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
  GripVertical,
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
            className="divide-y divide-dashed rounded-3xl border border-dashed border-input"
          >
            {items.completed.map((item) => (
              <ItemRow key={item._id} item={item} />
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

/**
 * The items to do, in the group's shared order. Only the handle starts a
 * drag: it takes the touch for itself (`touch-none`), so the rest of the
 * row still scrolls the page and swipes between tabs.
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
    // A few pixels of travel, so a tap on the handle is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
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
          {items.map((item) => (
            <SortableItemRow key={item._id} item={item} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableItemRow({ item }: { item: ListItem }) {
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
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && "relative z-10 bg-card shadow-lg")}
      handle={
        <Button
          ref={setActivatorNodeRef}
          variant="ghost"
          size="icon"
          {...attributes}
          {...listeners}
          disabled={!live}
          aria-label={m.items.move(item.text)}
          className="size-11 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
        >
          <GripVertical aria-hidden="true" className="size-5" />
        </Button>
      }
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

function ItemRow({
  item,
  ref,
  style,
  className,
  handle,
}: {
  item: ListItem;
  ref?: React.Ref<HTMLLIElement>;
  style?: React.CSSProperties;
  className?: string;
  handle?: React.ReactNode;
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

  return (
    <li
      ref={ref}
      style={style}
      className={cn(
        "flex items-center pr-2 pl-5",
        handle ? "gap-1" : "gap-2",
        className,
      )}
    >
      <label
        className={cn(
          "flex min-h-11 min-w-0 flex-1 items-center gap-3 py-1",
          live && "cursor-pointer",
        )}
      >
        <Checkbox
          className="size-5 rounded-[6px] border-2"
          checked={item.completed}
          disabled={!live}
          onCheckedChange={(checked) =>
            void setCompleted({ itemId: item._id, completed: checked }).catch(
              notifyError,
            )
          }
        />
        <span
          aria-hidden="true"
          data-emoji={emoji}
          className="shrink-0 text-xl leading-none select-none before:content-[attr(data-emoji)]"
        />
        <span
          className={
            item.completed
              ? "crossed-off truncate text-[1.0625rem] text-muted-foreground"
              : "truncate text-[1.0625rem]"
          }
        >
          {item.text}
        </span>
      </label>
      {handle}
      <Button
        variant="ghost"
        size="icon"
        aria-label={m.items.remove(item.text)}
        className="size-11 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        disabled={!live}
        onClick={() => void remove({ itemId: item._id }).catch(notifyError)}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </li>
  );
}
