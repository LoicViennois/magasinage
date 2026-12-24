import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "cn";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  Check,
  EllipsisVertical,
  House,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "#/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { selectOnFocus } from "#/features/expenses/select-on-focus";
import { useItems } from "#/features/items/use-list";
import { useIsLive } from "#/features/offline/queries";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";

export type SecondaryList = FunctionReturnType<typeof api.lists.list>[number];

/**
 * The group's lists, opened from the list's title: a tap opens one, and the
 * secondary ones can be created, renamed and deleted (LST-001 to 005).
 */
export function ListsSheet({
  groupId,
  lists,
  openId,
  onOpenList,
  open,
  onOpenChange,
}: {
  groupId: Id<"groups">;
  lists: ReadonlyArray<SecondaryList>;
  /** The open list; none for the main one. */
  openId: Id<"lists"> | undefined;
  onOpenList: (listId: Id<"lists"> | undefined) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const isPhone = useIsMobile();
  const [removing, setRemoving] = useState<SecondaryList | null>(null);

  const body = (
    <ListsBody
      groupId={groupId}
      lists={lists}
      openId={openId}
      onOpenList={(listId) => {
        onOpenList(listId);
        onOpenChange(false);
      }}
      onRemove={(list) => {
        onOpenChange(false);
        setRemoving(list);
      }}
    />
  );

  return (
    <>
      {isPhone ? (
        <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
          <DrawerContent className="pb-[env(safe-area-inset-bottom)]">
            <DrawerHeader className="pb-2 text-left!">
              <DrawerTitle className="lettering text-2xl">
                {m.lists.title}
              </DrawerTitle>
            </DrawerHeader>
            <div className="overflow-y-auto px-4 pt-1 pb-5">{body}</div>
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="lettering text-2xl">
                {m.lists.title}
              </DialogTitle>
            </DialogHeader>
            {body}
          </DialogContent>
        </Dialog>
      )}
      <RemoveListDialog list={removing} onClose={() => setRemoving(null)} />
    </>
  );
}

function ListsBody({
  groupId,
  lists,
  openId,
  onOpenList,
  onRemove,
}: {
  groupId: Id<"groups">;
  lists: ReadonlyArray<SecondaryList>;
  openId: Id<"lists"> | undefined;
  onOpenList: (listId: Id<"lists"> | undefined) => void;
  onRemove: (list: SecondaryList) => void;
}) {
  const live = useIsLive();
  const headingId = useId();
  const createList = useMutation(api.lists.create);
  const renameList = useMutation(api.lists.rename);
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<Id<"lists"> | null>(null);

  return (
    <div className="flex flex-col gap-4 text-base">
      <ListRow
        list={{ groupId }}
        name={m.lists.main}
        icon={<House aria-hidden="true" className="size-5" />}
        current={openId === undefined}
        onOpen={() => onOpenList(undefined)}
      />
      <section
        aria-labelledby={lists.length > 0 ? headingId : undefined}
        className="flex flex-col gap-2"
      >
        {lists.length > 0 && (
          <>
            <h3 id={headingId} className="pl-1 text-sm text-muted-foreground">
              {m.lists.secondary}
            </h3>
            <ul className="flex flex-col gap-1">
              {lists.map((list) => (
                <li key={list._id}>
                  {renamingId === list._id ? (
                    <NameForm
                      initial={list.name}
                      submitLabel={m.common.save}
                      onCancel={() => setRenamingId(null)}
                      onSubmit={async (name) => {
                        if (name !== list.name) {
                          await renameList({ listId: list._id, name });
                        }
                        setRenamingId(null);
                      }}
                    />
                  ) : (
                    <ListRow
                      list={{ groupId, listId: list._id }}
                      name={list.name}
                      icon={<MapPin aria-hidden="true" className="size-5" />}
                      secondary
                      current={openId === list._id}
                      onOpen={() => onOpenList(list._id)}
                      menu={
                        <ListMenu
                          name={list.name}
                          disabled={!live}
                          onRename={() => {
                            setCreating(false);
                            setRenamingId(list._id);
                          }}
                          onRemove={() => onRemove(list)}
                        />
                      }
                    />
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        {creating ? (
          <NameForm
            initial=""
            submitLabel={m.lists.create}
            onCancel={() => setCreating(false)}
            onSubmit={async (name) => {
              onOpenList(await createList({ groupId, name }));
            }}
          />
        ) : (
          <button
            type="button"
            disabled={!live}
            onClick={() => {
              setRenamingId(null);
              setCreating(true);
            }}
            className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-3xl border border-dashed border-input px-5 text-left font-semibold text-primary outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
          >
            <Plus aria-hidden="true" className="size-5 shrink-0" />
            {m.lists.add}
          </button>
        )}
        {!live && (
          <p className="pl-1 text-sm text-pretty text-muted-foreground">
            {m.lists.needsNetwork}
          </p>
        )}
      </section>
    </div>
  );
}

function ListRow({
  list,
  name,
  icon,
  secondary = false,
  current,
  onOpen,
  menu,
}: {
  list: Parameters<typeof useItems>[0];
  name: string;
  icon: ReactNode;
  secondary?: boolean;
  current: boolean;
  onOpen: () => void;
  menu?: ReactNode;
}) {
  const toDo = useItems(list)?.active.length;
  return (
    <div
      className={cn(
        "flex items-center rounded-3xl",
        current && (secondary ? "bg-citron/30 dark:bg-citron/15" : "bg-accent"),
      )}
    >
      <button
        type="button"
        aria-current={current || undefined}
        onClick={onOpen}
        className={cn(
          "flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-3xl py-2 pr-3 pl-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          !current && "hover:bg-muted",
        )}
      >
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full",
            secondary
              ? "bg-citron text-citron-foreground"
              : "bg-primary/15 text-foreground",
          )}
        >
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{name}</span>
          {toDo !== undefined && (
            <span className="block text-sm text-muted-foreground">
              {m.lists.toDo(toDo)}
            </span>
          )}
        </span>
        {current && <Check aria-hidden="true" className="size-5 shrink-0" />}
      </button>
      {menu}
    </div>
  );
}

function ListMenu({
  name,
  disabled,
  onRename,
  onRemove,
}: {
  name: string;
  disabled: boolean;
  onRename: () => void;
  onRemove: () => void;
}) {
  // Renaming or deleting takes the focus elsewhere: the closing menu must not
  // bring it back to its button.
  const leaving = useRef(false);
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) {
          leaving.current = false;
        }
      }}
    >
      <DropdownMenuTrigger
        disabled={disabled}
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={m.lists.actions(name)}
            className="mr-1 size-11 shrink-0 rounded-full"
          />
        }
      >
        <EllipsisVertical aria-hidden="true" className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        finalFocus={() => !leaving.current}
        className="w-48 rounded-2xl"
      >
        <DropdownMenuItem
          className="min-h-12 gap-3 rounded-xl px-3 text-base"
          onClick={() => {
            leaving.current = true;
            onRename();
          }}
        >
          <Pencil aria-hidden="true" />
          {m.items.renameAction}
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          className="min-h-12 gap-3 rounded-xl px-3 text-base"
          onClick={() => {
            leaving.current = true;
            onRemove();
          }}
        >
          <Trash2 aria-hidden="true" />
          {m.items.removeAction}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A list's name, to create or rename it. A refusal keeps the field open. */
function NameForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<void>;
  onCancel: () => void;
}) {
  const inputId = useId();
  const live = useIsLive();
  const [name, setName] = useState(initial);
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || pending) {
      return;
    }
    setPending(true);
    try {
      await onSubmit(trimmed);
    } catch (error) {
      notifyError(error);
      setPending(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          // Closes the field, not the sheet around it.
          event.stopPropagation();
          onCancel();
        }
      }}
      className="flex min-h-16 items-center gap-1.5"
    >
      <Label htmlFor={inputId} className="sr-only">
        {m.lists.nameLabel}
      </Label>
      <Input
        id={inputId}
        value={name}
        onChange={(event) => setName(event.target.value)}
        onFocus={selectOnFocus}
        placeholder={m.lists.nameLabel}
        maxLength={80}
        autoComplete="off"
        enterKeyHint="done"
        autoFocus
        className="h-11 min-w-0 flex-1"
      />
      <Button
        type="submit"
        disabled={!live || !name.trim() || pending}
        className="h-11 shrink-0"
      >
        {submitLabel}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 shrink-0 text-muted-foreground"
        aria-label={m.common.cancel}
        onClick={onCancel}
      >
        <X aria-hidden="true" />
      </Button>
    </form>
  );
}

/** Asks what to do with the items left, if any, then deletes the list. */
function RemoveListDialog({
  list,
  onClose,
}: {
  list: SecondaryList | null;
  onClose: () => void;
}) {
  // The dialog keeps its words while it fades out.
  const [shown, setShown] = useState(list);
  if (list && list !== shown) {
    setShown(list);
  }
  return (
    <AlertDialog
      open={list !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <AlertDialogContent>
        {shown && <RemoveListChoices list={shown} onClose={onClose} />}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RemoveListChoices({
  list,
  onClose,
}: {
  list: SecondaryList;
  onClose: () => void;
}) {
  const removeList = useMutation(api.lists.remove);
  const live = useIsLive();
  const left =
    useItems({ groupId: list.groupId, listId: list._id })?.active.length ?? 0;
  // The number of items goes down to none as they leave with the list: the
  // choices stay as they were chosen.
  const [asked, setAsked] = useState(left);
  const [chosen, setChosen] = useState(false);
  if (!chosen && asked !== left) {
    setAsked(left);
  }

  const remove = (keepItems: boolean) => {
    setChosen(true);
    // Closed at once, so a refusal's message is not behind the dialog.
    onClose();
    removeList({ listId: list._id, keepItems }).then(
      () => notifySuccess(m.lists.removed(list.name)),
      notifyError,
    );
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{m.lists.removeTitle(list.name)}</AlertDialogTitle>
        <AlertDialogDescription>
          {asked > 0 ? m.lists.removeLeft(asked) : m.lists.removeEmpty}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className="flex min-w-0 flex-col gap-2">
        {asked > 0 ? (
          <>
            <Button
              size="lg"
              disabled={!live}
              className="h-auto min-h-12 py-2 whitespace-normal"
              onClick={() => remove(true)}
            >
              {m.lists.keepItems}
            </Button>
            <Button
              size="lg"
              variant="destructive"
              disabled={!live}
              onClick={() => remove(false)}
            >
              {m.lists.removeAll}
            </Button>
          </>
        ) : (
          <Button
            size="lg"
            variant="destructive"
            disabled={!live}
            onClick={() => remove(false)}
          >
            {m.lists.remove}
          </Button>
        )}
        {!live && (
          <p className="text-center text-sm text-pretty text-muted-foreground">
            {m.lists.needsNetwork}
          </p>
        )}
        <AlertDialogCancel size="lg">{m.common.cancel}</AlertDialogCancel>
      </div>
    </>
  );
}
