import { useId, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { EMOJI_CATALOG, filterEmojiCatalog } from "#convex/lib/itemEmoji";
import type { EmojiCategoryId, EmojiEntry } from "#convex/lib/itemEmoji";
import { Button } from "#/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "#/components/ui/drawer";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "#/components/ui/popover";
import { toast } from "#/components/ui/toast";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/i18n";

const CATEGORY_ORDER: ReadonlyArray<EmojiCategoryId> = [
  "produce",
  "dairy",
  "bakery",
  "protein",
  "pantry",
  "drinks",
  "household",
];

const HAS_PICTOGRAPH = /\p{Extended_Pictographic}/u;

/**
 * Trigger button + responsive picker (bottom sheet on phone, popover on
 * desktop) that changes an item's emoji, in the list and in the group's
 * catalog.
 */
export function ItemEmojiPicker({
  itemText,
  emoji,
  onSelect,
  triggerLabel,
  triggerClassName,
  disabled = false,
  allowSameEmoji = false,
}: {
  itemText: string;
  emoji: string;
  onSelect: (emoji: string) => void;
  triggerLabel?: string;
  /** Replaces the trigger's default size (`size-9`). */
  triggerClassName?: string;
  disabled?: boolean;
  allowSameEmoji?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const isPhone = useIsMobile();

  const handleSelect = (nextEmoji: string) => {
    setOpen(false);
    if (allowSameEmoji || nextEmoji !== emoji) {
      onSelect(nextEmoji);
    }
  };

  const label = triggerLabel ?? m.items.changeEmoji(itemText, emoji);
  const triggerButton = (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none",
        triggerClassName ?? "size-9",
      )}
    >
      <span
        aria-hidden="true"
        data-emoji={emoji}
        className="text-xl leading-none before:content-[attr(data-emoji)]"
      />
    </button>
  );

  if (isPhone) {
    return (
      <Drawer open={open} onOpenChange={setOpen} showSwipeHandle>
        <DrawerTrigger render={triggerButton} />
        <DrawerContent className="pb-[env(safe-area-inset-bottom)]">
          <DrawerHeader className="flex-row items-center justify-between gap-3 pb-2 text-left!">
            <DrawerTitle className="lettering truncate text-2xl">
              {m.items.emojiPickerTitle(itemText)}
            </DrawerTitle>
            <DrawerClose render={<Button variant="ghost" size="sm" />}>
              {m.common.done}
            </DrawerClose>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pt-2 pb-5">
            <EmojiPickerBody currentEmoji={emoji} onSelect={handleSelect} />
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={triggerButton} />
      <PopoverContent align="start" className="w-80 gap-3 p-3">
        <PopoverHeader>
          <PopoverTitle className="truncate text-base">
            {m.items.emojiPickerTitle(itemText)}
          </PopoverTitle>
        </PopoverHeader>
        <EmojiPickerBody currentEmoji={emoji} onSelect={handleSelect} />
      </PopoverContent>
    </Popover>
  );
}

function EmojiPickerBody({
  currentEmoji,
  onSelect,
}: {
  currentEmoji: string;
  onSelect: (emoji: string) => void;
}) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const trimmed = query.trim();
  const matches = filterEmojiCatalog(query);
  const customEmoji =
    trimmed.length > 0 &&
    trimmed.length <= 16 &&
    HAS_PICTOGRAPH.test(trimmed) &&
    !EMOJI_CATALOG.some((entry) => entry.emoji === trimmed)
      ? trimmed
      : null;

  const grouped = CATEGORY_ORDER.map((category) => ({
    category,
    entries: matches.filter((entry) => entry.category === category),
  })).filter((group) => group.entries.length > 0);

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Label htmlFor={searchId} className="sr-only">
          {m.items.emojiSearchLabel}
        </Label>
        <Input
          id={searchId}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={m.items.emojiSearchPlaceholder}
          autoComplete="off"
        />
      </div>

      {customEmoji && (
        <Button
          type="button"
          variant="secondary"
          className="justify-start gap-2"
          onClick={() => onSelect(customEmoji)}
        >
          <span aria-hidden="true" className="text-lg">
            {customEmoji}
          </span>
          {m.items.emojiUseCustom(customEmoji)}
        </Button>
      )}

      {grouped.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">
          {m.items.emojiEmpty}
        </p>
      ) : (
        <div className="flex max-h-64 flex-col gap-3 overflow-y-auto pr-1">
          {grouped.map(({ category, entries }) => (
            <div key={category} className="flex flex-col gap-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                {m.items.emojiCategories[category]}
              </p>
              <div className="grid grid-cols-7 gap-1">
                {entries.map((entry: EmojiEntry) => {
                  const selected = entry.emoji === currentEmoji;
                  return (
                    <button
                      key={entry.emoji}
                      type="button"
                      aria-label={m.items.emojiChoose(
                        entry.labelFr,
                        entry.emoji,
                      )}
                      aria-pressed={selected}
                      onClick={() => onSelect(entry.emoji)}
                      className={cn(
                        "flex size-9 items-center justify-center rounded-lg text-xl transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                        selected && "bg-secondary ring-2 ring-primary",
                      )}
                    >
                      <span aria-hidden="true">{entry.emoji}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The emoji as a guest sees it: a tap invites them to create an account,
 * since only members with an account change emojis.
 */
export function GuestEmojiButton({
  itemText,
  emoji,
  className,
  disabled = false,
}: {
  itemText: string;
  emoji: string;
  /** Replaces the button's default size (`size-9`). */
  className?: string;
  disabled?: boolean;
}) {
  const navigate = useNavigate();
  const label = m.items.changeEmoji(itemText, emoji);

  const invite = () => {
    const toastId = toast.add({
      title: m.items.emojiNeedsAccount,
      timeout: 8000,
      actionProps: {
        children: m.guest.createAccount,
        onClick: () => {
          toast.close(toastId);
          void navigate({ to: "/account" });
        },
      },
    });
  };

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={invite}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none",
        className ?? "size-9",
      )}
    >
      <span
        aria-hidden="true"
        data-emoji={emoji}
        className="text-xl leading-none before:content-[attr(data-emoji)]"
      />
    </button>
  );
}
