import { useId, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { EMOJI_CATALOG, filterEmojiCatalog } from "#convex/lib/itemEmoji";
import type { EmojiCategoryId } from "#convex/lib/itemEmoji";
import {
  EXPENSE_EMOJI_CATEGORIES,
  PLACE_EMOJI_CATALOG,
  STORE_EMOJI_CATEGORIES,
  filterPlaceEmojis,
} from "#convex/lib/placeEmoji";
import type { PlaceEmojiCategoryId } from "#convex/lib/placeEmoji";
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
 * An emoji drawn from an attribute, so it stays out of the text a screen
 * reader or a test reads: the label that names it says what it means.
 */
export function EmojiGlyph({
  emoji,
  className = "text-xl",
}: {
  emoji: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-emoji={emoji}
      className={cn(
        "shrink-0 leading-none before:content-[attr(data-emoji)]",
        className,
      )}
    />
  );
}

/** What a picker proposes: grocery items, shops, or any expense. */
export type EmojiPickerKind = "item" | "store" | "expense";

type PickerSection = {
  id: string;
  title: string;
  entries: Array<{ emoji: string; labelFr: string }>;
};

type PickerCatalog = {
  searchPlaceholder: string;
  knownEmojis: ReadonlySet<string>;
  sections: (query: string) => Array<PickerSection>;
};

function placeCatalog(
  categories: ReadonlyArray<PlaceEmojiCategoryId>,
): PickerCatalog {
  return {
    searchPlaceholder: m.places.emojiSearchPlaceholder,
    knownEmojis: new Set(
      PLACE_EMOJI_CATALOG.filter((entry) =>
        categories.includes(entry.category),
      ).map((entry) => entry.emoji),
    ),
    sections: (query) => {
      const matches = filterPlaceEmojis(query, categories);
      return categories
        .map((id) => ({
          id,
          title: m.places.categories[id],
          entries: matches.filter((entry) => entry.category === id),
        }))
        .filter((section) => section.entries.length > 0);
    },
  };
}

function pickerCatalog(kind: EmojiPickerKind): PickerCatalog {
  if (kind === "store") {
    return placeCatalog(STORE_EMOJI_CATEGORIES);
  }
  if (kind === "expense") {
    return placeCatalog(EXPENSE_EMOJI_CATEGORIES);
  }
  return {
    searchPlaceholder: m.items.emojiSearchPlaceholder,
    knownEmojis: new Set(EMOJI_CATALOG.map((entry) => entry.emoji)),
    sections: (query) => {
      const matches = filterEmojiCatalog(query);
      return CATEGORY_ORDER.map((id) => ({
        id,
        title: m.items.emojiCategories[id],
        entries: matches.filter((entry) => entry.category === id),
      })).filter((section) => section.entries.length > 0);
    },
  };
}

/**
 * Trigger button + responsive picker (bottom sheet on phone, popover on
 * desktop) that changes the emoji of an item (in the list and in the group's
 * catalog), of a store, or of an expense.
 */
export function EmojiPicker({
  kind = "item",
  itemText,
  emoji,
  onSelect,
  triggerLabel,
  triggerClassName,
  disabled = false,
  allowSameEmoji = false,
}: {
  kind?: EmojiPickerKind;
  /** What the emoji belongs to: an item, store or expense name. */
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
            <EmojiPickerBody
              kind={kind}
              currentEmoji={emoji}
              onSelect={handleSelect}
            />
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
        <EmojiPickerBody
          kind={kind}
          currentEmoji={emoji}
          onSelect={handleSelect}
        />
      </PopoverContent>
    </Popover>
  );
}

function EmojiPickerBody({
  kind,
  currentEmoji,
  onSelect,
}: {
  kind: EmojiPickerKind;
  currentEmoji: string;
  onSelect: (emoji: string) => void;
}) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const trimmed = query.trim();
  const catalog = pickerCatalog(kind);
  const customEmoji =
    trimmed.length > 0 &&
    trimmed.length <= 16 &&
    HAS_PICTOGRAPH.test(trimmed) &&
    !catalog.knownEmojis.has(trimmed)
      ? trimmed
      : null;

  const grouped = catalog.sections(query);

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
          placeholder={catalog.searchPlaceholder}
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
          {grouped.map(({ id, title, entries }) => (
            <div key={id} className="flex flex-col gap-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                {title}
              </p>
              <div className="grid grid-cols-7 gap-1">
                {entries.map((entry) => {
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
