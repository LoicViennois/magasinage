import { useDeferredValue, useId, useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { RotateCcw, Trash2, X } from "lucide-react";
import { api } from "#convex/_generated/api";
import { useSessionQuery } from "#/features/offline/queries";
import {
  DEFAULT_CATALOG_ITEMS,
  DEFAULT_ITEM_EMOJI,
  filterDefaultCatalogItems,
  matchDefaultEmoji,
} from "#convex/lib/itemEmoji";
import type { DefaultCatalogItem } from "#convex/lib/itemEmoji";
import { normalizeItemName } from "#convex/lib/itemText";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { ItemEmojiPicker } from "./emoji-picker";

const INITIAL_VISIBLE_DEFAULTS = 12;
const SHOW_MORE_STEP = 24;
const MAX_SEARCH_RESULTS = 50;

/**
 * Admin only: global emoji catalog on `/account` with four sub-sections:
 * - Pending unknown items added by users without a default emoji
 * - Custom emojis (overrides of default items and assigned pending items)
 * - Items already added to any list (searchable), including those whose
 *   emoji was guessed from a keyword
 * - Default items (searchable)
 */
export function EmojiCatalogSection() {
  const catalog = useSessionQuery(api.emojiCatalog.get, {});
  const setOverride = useMutation(api.emojiCatalog.setOverride);
  const removeOverride = useMutation(api.emojiCatalog.removeOverride);
  const dismissPending = useMutation(api.emojiCatalog.dismissPending);

  const searchId = useId();
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_DEFAULTS);

  const pending = catalog?.pending ?? [];
  const overrides = catalog?.overrides ?? [];

  const overrideKeys = useMemo(
    () => new Set(overrides.map((item) => item.normalizedText)),
    [overrides],
  );

  const filteredDefaults = useMemo(() => {
    const available = DEFAULT_CATALOG_ITEMS.filter(
      (item) => !overrideKeys.has(item.normalizedText),
    );
    const trimmed = search.trim();
    if (!trimmed) {
      return available;
    }
    const matches = filterDefaultCatalogItems(available, trimmed);
    const normalizedQuery = normalizeItemName(trimmed);
    const matchedEmoji = matchDefaultEmoji(trimmed);
    if (
      matchedEmoji &&
      normalizedQuery &&
      !overrideKeys.has(normalizedQuery) &&
      !matches.some((item) => item.normalizedText === normalizedQuery)
    ) {
      const customQueryItem: DefaultCatalogItem = {
        normalizedText: normalizedQuery,
        label: trimmed,
        labelEn: trimmed,
        emoji: matchedEmoji,
        category: "pantry",
        keywords: [],
      };
      return [customQueryItem, ...matches];
    }
    return matches;
  }, [overrideKeys, search]);

  const isSearching = search.trim().length > 0;
  const visibleDefaults = isSearching
    ? filteredDefaults.slice(0, MAX_SEARCH_RESULTS)
    : filteredDefaults.slice(0, visibleCount);
  const canShowMore = !isSearching && visibleCount < filteredDefaults.length;

  const onSetOverride = async (label: string, emoji: string) => {
    try {
      await setOverride({ label, emoji });
      notifySuccess(m.emojiCatalog.overrideSaved(label, emoji));
    } catch (error) {
      notifyError(error);
    }
  };

  const onRemoveOverride = async (normalizedText: string, label: string) => {
    try {
      await removeOverride({ normalizedText });
      notifySuccess(m.emojiCatalog.overrideRemoved(label));
    } catch (error) {
      notifyError(error);
    }
  };

  const onDismissPending = async (normalizedText: string) => {
    try {
      await dismissPending({ normalizedText });
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <section aria-labelledby="emoji-catalog-heading" className="space-y-6">
      <div>
        <h2 id="emoji-catalog-heading" className="lettering text-2xl">
          {m.emojiCatalog.sectionTitle}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {m.emojiCatalog.sectionHint}
        </p>
      </div>

      {catalog === undefined ? (
        <p className="text-sm text-muted-foreground">{m.common.loading}</p>
      ) : (
        <>
          {/* Pending items without a default emoji */}
          <section
            aria-labelledby="emoji-pending-heading"
            className="space-y-3"
          >
            <h3 id="emoji-pending-heading" className="text-base font-semibold">
              {m.emojiCatalog.pendingTitle(pending.length)}
            </h3>
            {pending.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {m.emojiCatalog.pendingEmpty}
              </p>
            ) : (
              <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
                {pending.map((item) => (
                  <li
                    key={item._id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <ItemEmojiPicker
                        itemText={item.label}
                        emoji={DEFAULT_ITEM_EMOJI}
                        allowSameEmoji
                        triggerLabel={m.emojiCatalog.assignEmoji(item.label)}
                        onSelect={(emoji) =>
                          void onSetOverride(item.label, emoji)
                        }
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{item.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {m.emojiCatalog.pendingCount(item.count)}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={m.emojiCatalog.dismissPending(item.label)}
                      className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => void onDismissPending(item.normalizedText)}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Custom emojis (overrides & assigned pending items) */}
          <section aria-labelledby="emoji-custom-heading" className="space-y-3">
            <h3 id="emoji-custom-heading" className="text-base font-semibold">
              {m.emojiCatalog.customTitle(overrides.length)}
            </h3>
            {overrides.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {m.emojiCatalog.customEmpty}
              </p>
            ) : (
              <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
                {overrides.map((item) => (
                  <li
                    key={item._id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <ItemEmojiPicker
                        itemText={item.label}
                        emoji={item.emoji}
                        onSelect={(emoji) =>
                          void onSetOverride(item.label, emoji)
                        }
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{item.label}</p>
                        {item.defaultEmoji && (
                          <p className="text-xs text-muted-foreground">
                            {m.emojiCatalog.defaultEmojiHint(item.defaultEmoji)}
                          </p>
                        )}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={m.emojiCatalog.removeOverride(item.label)}
                      title={m.emojiCatalog.removeOverride(item.label)}
                      className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() =>
                        void onRemoveOverride(item.normalizedText, item.label)
                      }
                    >
                      {item.defaultEmoji ? (
                        <RotateCcw aria-hidden="true" />
                      ) : (
                        <Trash2 aria-hidden="true" />
                      )}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <ListItemsSearch onSetOverride={onSetOverride} />

          {/* Default items with search */}
          <section
            aria-labelledby="emoji-defaults-heading"
            className="space-y-3"
          >
            <h3 id="emoji-defaults-heading" className="text-base font-semibold">
              {m.emojiCatalog.defaultsTitle}
            </h3>
            <div>
              <Label htmlFor={searchId} className="sr-only">
                {m.emojiCatalog.searchLabel}
              </Label>
              <Input
                id={searchId}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={m.emojiCatalog.searchPlaceholder}
                autoComplete="off"
              />
            </div>
            {visibleDefaults.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {m.emojiCatalog.searchEmpty}
              </p>
            ) : (
              <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
                {visibleDefaults.map((item) => (
                  <li
                    key={item.normalizedText}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <ItemEmojiPicker
                        itemText={item.label}
                        emoji={item.emoji}
                        onSelect={(emoji) =>
                          void onSetOverride(item.label, emoji)
                        }
                      />
                      <span className="truncate font-medium">{item.label}</span>
                    </div>
                    {item.keywords.length > 0 && (
                      <Badge variant="secondary" className="shrink-0">
                        {m.items.emojiCategories[item.category]}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {canShowMore && (
              <Button
                variant="outline"
                onClick={() =>
                  setVisibleCount((count) => count + SHOW_MORE_STEP)
                }
              >
                {m.emojiCatalog.showMore}
              </Button>
            )}
          </section>
        </>
      )}
    </section>
  );
}

/**
 * Searches the items already added to any list, so the admin can correct an
 * emoji guessed from a keyword (e.g. a "flexible binder" shown as a soup).
 */
function ListItemsSearch({
  onSetOverride,
}: {
  onSetOverride: (label: string, emoji: string) => Promise<void>;
}) {
  const searchId = useId();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const results = useSessionQuery(
    api.emojiCatalog.searchListItems,
    deferredSearch ? { search: deferredSearch } : "skip",
  );

  return (
    <section aria-labelledby="emoji-list-items-heading" className="space-y-3">
      <h3 id="emoji-list-items-heading" className="text-base font-semibold">
        {m.emojiCatalog.listItemsTitle}
      </h3>
      <div>
        <Label htmlFor={searchId} className="sr-only">
          {m.emojiCatalog.listItemsSearchLabel}
        </Label>
        <Input
          id={searchId}
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={m.emojiCatalog.listItemsSearchPlaceholder}
          autoComplete="off"
        />
      </div>
      {!deferredSearch ? (
        <p className="text-sm text-muted-foreground">
          {m.emojiCatalog.listItemsHint}
        </p>
      ) : results === undefined ? null : results.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {m.emojiCatalog.listItemsEmpty}
        </p>
      ) : (
        <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
          {results.map((item) => (
            <li
              key={item.normalizedText}
              className="flex items-center gap-2 px-4 py-2.5 text-sm"
            >
              <ItemEmojiPicker
                itemText={item.label}
                emoji={item.emoji}
                onSelect={(emoji) => void onSetOverride(item.label, emoji)}
              />
              <span className="min-w-0 break-words font-medium">
                {item.label}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
