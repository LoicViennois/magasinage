import { useLayoutEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { Check, Pencil, X } from "lucide-react";
import { api } from "#convex/_generated/api";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { selectOnFocus } from "#/features/expenses/select-on-focus";
import { useIsLive } from "#/features/offline/queries";
import { m } from "#/i18n";
import { notifyError } from "#/lib/notify";
import type { Group } from "./members-panel";

/**
 * The group's name, for its owners to change in place. Works like renaming
 * an item: Enter or a tap elsewhere saves, Escape or the cross gives up.
 */
export function RenameGroup({ group }: { group: Group }) {
  const live = useIsLive();
  const rename = useMutation(api.groups.rename).withOptimisticUpdate(
    (store, { groupId, name }) => {
      const current = store.getQuery(api.groups.get, { groupId });
      if (current) {
        store.setQuery(api.groups.get, { groupId }, { ...current, name });
      }
      const groups = store.getQuery(api.groups.list, {});
      if (groups) {
        store.setQuery(
          api.groups.list,
          {},
          groups.map((g) => (g._id === groupId ? { ...g, name } : g)),
        );
      }
    },
  );
  // The name being typed while the group is being renamed.
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;
  // Set at once when the field closes: a late blur must not save again.
  const open = useRef(false);
  // Back on the row once the field closes, for the keyboard.
  const row = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  useLayoutEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false;
      row.current?.focus();
    }
  }, [editing]);

  const close = (focusRow = true) => {
    open.current = false;
    refocus.current = focusRow;
    setDraft(null);
  };
  const save = (focusRow = true) => {
    const name = draft?.trim();
    if (!open.current || !live || !name) {
      return;
    }
    close(focusRow);
    if (name !== group.name) {
      void rename({ groupId: group._id, name }).catch(notifyError);
    }
  };

  return (
    <div className="overflow-hidden rounded-3xl border bg-card">
      {editing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
          // Tapping elsewhere saves, so a stray tap leaves nothing open.
          onBlur={(event) => {
            if (event.currentTarget.contains(event.relatedTarget)) {
              return;
            }
            if (live && draft.trim()) {
              save(false);
            } else if (open.current) {
              close(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              close();
            }
          }}
          className="flex min-h-16 items-center gap-1 py-2 pr-2 pl-4"
        >
          <Label htmlFor="rename-group" className="sr-only">
            {m.groups.nameLabel}
          </Label>
          <Input
            id="rename-group"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={selectOnFocus}
            maxLength={80}
            autoComplete="off"
            enterKeyHint="done"
            autoFocus
            className="h-11 min-w-0 flex-1"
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
            onClick={() => close()}
          >
            <X aria-hidden="true" />
          </Button>
        </form>
      ) : (
        <button
          ref={row}
          type="button"
          disabled={!live}
          onClick={() => {
            open.current = true;
            setDraft(group.name);
          }}
          className="flex min-h-16 w-full items-center gap-3 rounded-3xl px-4 py-3 text-left transition-colors outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-60"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-muted-foreground">
              {m.groups.nameLabel}
            </span>
            <span className="block truncate font-semibold text-foreground">
              {group.name}
            </span>
          </span>
          <span className="sr-only">{m.groups.rename}</span>
          <Pencil
            aria-hidden="true"
            className="size-5 shrink-0 text-muted-foreground"
          />
        </button>
      )}
    </div>
  );
}
