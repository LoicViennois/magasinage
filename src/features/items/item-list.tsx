import { useRef, useState } from "react";
import { cn } from "cn";
import { useMutation, useQuery } from "convex/react";
import { ChevronRight, Plus, ShoppingBasket, Trash2 } from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Doc, Id } from "#convex/_generated/dataModel";
import { PhoneAddButton } from "#/components/app/phone-add-button";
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
export function ItemList({
  groupId,
  active = true,
}: {
  groupId: Id<"groups">;
  /** False while another tab is shown: the round add button goes away. */
  active?: boolean;
}) {
  const items = useQuery(api.items.list, { groupId });
  const clearCompleted = useMutation(api.items.clearCompleted);
  const [showCompleted, setShowCompleted] = useShowCompleted();
  const isPhone = useIsMobile();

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
      {isPhone ? (
        active && (
          <PhoneAddButton label={m.items.addTitle}>
            <AddItemForm groupId={groupId} autoFocus />
          </PhoneAddButton>
        )
      ) : (
        <AddItemForm groupId={groupId} />
      )}

      {items.active.length === 0 ? (
        // One item tall, so checking the last item moves nothing below.
        <p className="flex min-h-14 items-center gap-4 rounded-3xl border border-dashed border-input box-content pl-5 text-[1.0625rem] text-muted-foreground">
          <ShoppingBasket aria-hidden="true" className="size-6 shrink-0" />
          {m.items.empty}
        </p>
      ) : (
        <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
          {items.active.map((item) => (
            <ItemRow key={item._id} item={item} />
          ))}
        </ul>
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
 * keeps the focus (and the phone keyboard) for the next.
 */
function AddItemForm({
  groupId,
  autoFocus = false,
}: {
  groupId: Id<"groups">;
  autoFocus?: boolean;
}) {
  const addItem = useMutation(api.items.add);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!text.trim()) {
      return;
    }
    setPending(true);
    try {
      await addItem({ groupId, text });
      setText("");
      input.current?.focus();
    } catch (error) {
      notifyError(error);
    } finally {
      setPending(false);
    }
  };

  return (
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
        className="h-12"
      />
      <Button
        type="submit"
        size="lg"
        disabled={pending || !text.trim()}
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
}

function ItemRow({ item }: { item: Doc<"items"> }) {
  const args = { groupId: item.groupId };
  const setCompleted = useMutation(api.items.setCompleted).withOptimisticUpdate(
    (store, { itemId, completed }) => {
      const current = store.getQuery(api.items.list, args);
      if (!current) {
        return;
      }
      const all = [...current.active, ...current.completed];
      const updated = all.map((i) =>
        i._id === itemId ? { ...i, completed } : i,
      );
      store.setQuery(api.items.list, args, {
        active: updated.filter((i) => !i.completed),
        completed: updated.filter((i) => i.completed),
      });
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
    <li className="flex items-center gap-2 pr-2 pl-5">
      <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-4 py-2">
        <Checkbox
          className="size-6 rounded-[7px] border-2"
          checked={item.completed}
          onCheckedChange={(checked) =>
            void setCompleted({ itemId: item._id, completed: checked }).catch(
              notifyError,
            )
          }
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
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={m.items.remove(item.text)}
        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        onClick={() => void remove({ itemId: item._id }).catch(notifyError)}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </li>
  );
}
