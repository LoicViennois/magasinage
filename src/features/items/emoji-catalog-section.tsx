import { useDeferredValue, useId, useState } from "react";
import { useMutation } from "convex/react";
import { RotateCcw, Trash2, X } from "lucide-react";
import { api } from "#convex/_generated/api";
import { useSessionQuery } from "#/features/offline/queries";
import { DEFAULT_ITEM_EMOJI } from "#convex/lib/itemEmoji";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { ItemEmojiPicker } from "./emoji-picker";

/**
 * Admin only: the emoji catalog shared by every group, on `/account`. Members
 * change an item's emoji from the list itself; the admin keeps three sections:
 * - Pending items added without a recognised emoji: give one, or forget them
 * - Custom emojis: change, remove or forget them
 * - Remembered suggestions (searchable): forget any item groups suggest
 */
export function EmojiCatalogSection() {
  const catalog = useSessionQuery(api.emojiCatalog.get, {});
  const setOverride = useMutation(api.emojiCatalog.setOverride);
  const removeOverride = useMutation(api.emojiCatalog.removeOverride);
  const dismissPending = useMutation(api.emojiCatalog.dismissPending);
  const forgetItem = useMutation(api.emojiCatalog.forgetItem);

  const pending = catalog?.pending ?? [];
  const overrides = catalog?.overrides ?? [];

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

  const onForgetItem = async (normalizedText: string) => {
    try {
      await forgetItem({ normalizedText });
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
                    <div className="flex shrink-0 items-center">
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
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={m.emojiCatalog.forgetItem(item.label)}
                        title={m.emojiCatalog.forgetItem(item.label)}
                        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => void onForgetItem(item.normalizedText)}
                      >
                        <X aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <HistorySearch onForget={onForgetItem} />
        </>
      )}
    </section>
  );
}

/**
 * Searches the items that groups remember and suggest, so the admin can forget
 * any of them, even one that is neither pending nor custom.
 */
function HistorySearch({
  onForget,
}: {
  onForget: (normalizedText: string) => Promise<void>;
}) {
  const searchId = useId();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const results = useSessionQuery(
    api.emojiCatalog.searchHistory,
    deferredSearch ? { search: deferredSearch } : "skip",
  );

  return (
    <section aria-labelledby="emoji-history-heading" className="space-y-3">
      <h3 id="emoji-history-heading" className="text-base font-semibold">
        {m.emojiCatalog.historyTitle}
      </h3>
      <div>
        <Label htmlFor={searchId} className="sr-only">
          {m.emojiCatalog.historySearchLabel}
        </Label>
        <Input
          id={searchId}
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={m.emojiCatalog.historySearchPlaceholder}
          autoComplete="off"
        />
      </div>
      {!deferredSearch ? (
        <p className="text-sm text-muted-foreground">
          {m.emojiCatalog.historyHint}
        </p>
      ) : results === undefined ? null : results.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {m.emojiCatalog.historyEmpty}
        </p>
      ) : (
        <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
          {results.map((item) => (
            <li
              key={item.normalizedText}
              className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  data-emoji={item.emoji}
                  className="text-xl leading-none before:content-[attr(data-emoji)]"
                />
                <span className="min-w-0 break-words font-medium">
                  {item.label}
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={m.emojiCatalog.forgetItem(item.label)}
                title={m.emojiCatalog.forgetItem(item.label)}
                className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => void onForget(item.normalizedText)}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
