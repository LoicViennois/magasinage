import { useDeferredValue, useId, useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { X } from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { normalizeItemName } from "#convex/lib/itemText";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Skeleton } from "#/components/ui/skeleton";
import { useSessionQuery } from "#/features/offline/queries";
import { m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { GuestEmojiButton, ItemEmojiPicker } from "./emoji-picker";

const PAGE_SIZE = 40;

/**
 * The group's item catalog, in the group's settings: the items the group
 * added first, then the app's default items, each with the group's emoji.
 * Members with an account change an emoji, or remove an added item so it is
 * no longer suggested. Default items stay.
 */
export function GroupCatalogSection({
  groupId,
  isGuest,
}: {
  groupId: Id<"groups">;
  isGuest: boolean;
}) {
  const catalog = useSessionQuery(api.emojiCatalog.forGroup, { groupId });
  const setEmoji = useMutation(api.emojiCatalog.setEmoji);
  const forget = useMutation(api.emojiCatalog.forget);
  const searchId = useId();
  const [search, setSearch] = useState("");
  const query = normalizeItemName(useDeferredValue(search));
  const [shown, setShown] = useState(PAGE_SIZE);

  const entries = useMemo(() => {
    if (!catalog) return undefined;
    const ordered = [
      ...catalog.filter((entry) => !entry.isDefault),
      ...catalog.filter((entry) => entry.isDefault),
    ];
    return query
      ? ordered.filter((entry) =>
          normalizeItemName(entry.label).includes(query),
        )
      : ordered;
  }, [catalog, query]);

  const onForget = async (normalizedText: string, label: string) => {
    try {
      await forget({ groupId, normalizedText });
      notifySuccess(m.emojiCatalog.removed(label));
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <section aria-labelledby="catalog-heading" className="space-y-3">
      <div className="pl-1">
        <h3 id="catalog-heading" className="lettering text-2xl">
          {m.emojiCatalog.sectionTitle}
        </h3>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">
          {m.emojiCatalog.sectionHint}
        </p>
      </div>
      <div>
        <Label htmlFor={searchId} className="sr-only">
          {m.emojiCatalog.searchLabel}
        </Label>
        <Input
          id={searchId}
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setShown(PAGE_SIZE);
          }}
          placeholder={m.emojiCatalog.searchPlaceholder}
          autoComplete="off"
        />
      </div>
      {entries === undefined ? (
        <Skeleton aria-hidden="true" className="h-40 w-full rounded-3xl" />
      ) : entries.length === 0 ? (
        <p className="pl-1 text-sm text-muted-foreground">
          {m.emojiCatalog.empty}
        </p>
      ) : (
        <>
          <ul
            aria-labelledby="catalog-heading"
            className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card"
          >
            {entries.slice(0, shown).map((entry) => (
              <li
                key={entry.normalizedText}
                className="flex min-h-12 items-center gap-2 py-1 pr-2 pl-2"
              >
                {isGuest ? (
                  <GuestEmojiButton
                    itemText={entry.label}
                    emoji={entry.emoji}
                  />
                ) : (
                  <ItemEmojiPicker
                    itemText={entry.label}
                    emoji={entry.emoji}
                    onSelect={(emoji) =>
                      void setEmoji({
                        groupId,
                        label: entry.label,
                        emoji,
                      }).catch(notifyError)
                    }
                  />
                )}
                <p className="min-w-0 flex-1 truncate">{entry.label}</p>
                {entry.isDefault ? (
                  <Badge variant="outline" className="mr-2">
                    {m.emojiCatalog.defaultBadge}
                  </Badge>
                ) : (
                  !isGuest && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={m.emojiCatalog.remove(entry.label)}
                      title={m.emojiCatalog.remove(entry.label)}
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() =>
                        void onForget(entry.normalizedText, entry.label)
                      }
                    >
                      <X aria-hidden="true" />
                    </Button>
                  )
                )}
              </li>
            ))}
          </ul>
          {entries.length > shown && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setShown((count) => count + PAGE_SIZE * 2)}
            >
              {m.emojiCatalog.showMore(entries.length - shown)}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
