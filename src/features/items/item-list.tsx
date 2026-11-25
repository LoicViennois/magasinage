import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Plus, ShoppingBasket, Trash2 } from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Doc, Id } from "#convex/_generated/dataModel";
import { RoutePending } from "#/components/app/route-status";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { m } from "#/i18n";
import { notifyError } from "#/lib/notify";

/**
 * The group's shared checklist. Every member sees changes in real time;
 * toggles and deletions are applied optimistically.
 */
export function ItemList({ groupId }: { groupId: Id<"groups"> }) {
  const items = useQuery(api.items.list, { groupId });
  const clearCompleted = useMutation(api.items.clearCompleted);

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
    <div className="flex flex-col gap-6">
      <AddItemForm groupId={groupId} />

      {items.active.length === 0 ? (
        <Empty className="border-2 py-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShoppingBasket aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{m.items.empty}</EmptyTitle>
          </EmptyHeader>
        </Empty>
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
            <h3 id="completed-heading" className="lettering text-2xl">
              {m.items.completedHeading(items.completed.length)}
            </h3>
            <Button variant="ghost" size="sm" onClick={() => void onClear()}>
              {m.items.clearCompleted}
            </Button>
          </div>
          {/* Done items stay on the page, off the white sheet. */}
          <ul className="divide-y divide-dashed rounded-3xl border border-dashed border-input">
            {items.completed.map((item) => (
              <ItemRow key={item._id} item={item} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function AddItemForm({ groupId }: { groupId: Id<"groups"> }) {
  const addItem = useMutation(api.items.add);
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
        id="new-item"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={m.items.addPlaceholder}
        maxLength={200}
        autoComplete="off"
        className="h-12"
      />
      <Button
        type="submit"
        size="lg"
        disabled={pending || !text.trim()}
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
