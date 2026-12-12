import { useState } from "react";
import { Copy, Share, Share2, Trash2 } from "lucide-react";
import { Button } from "#/components/ui/button";
import { locale, m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { ConfirmButton } from "./confirm-button";
import { canShare, shareIconStyle } from "./share";

/** Copies a link, and says so. */
export async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    notifySuccess(m.groups.copied);
  } catch (error) {
    notifyError(error);
  }
}

/** Opens the device's share sheet with a link. */
export async function shareLink(data: ShareData) {
  try {
    await navigator.share(data);
  } catch (error) {
    // Closing the share sheet is not an error.
    if (!(error instanceof DOMException && error.name === "AbortError")) {
      notifyError(error);
    }
  }
}

/** The share icon of the device's own share buttons. */
export function ShareIcon() {
  const style = shareIconStyle(navigator.userAgent);
  const Icon = style === "apple" ? Share : Share2;
  return <Icon aria-hidden="true" data-share-icon={style} />;
}

export const formatDate = (timestamp: number) =>
  new Date(timestamp).toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
  });

/**
 * A link's buttons: the same size, an icon over a short word.
 * Delete, Copy, then Share, the main one, under the right thumb.
 */
const tile =
  "h-auto min-h-16 flex-1 basis-0 flex-col gap-1 rounded-2xl px-2 py-2.5 [&_svg:not([class*='size-'])]:size-5";

/**
 * The buttons that go with an invite or sign-up link, and when it expires.
 * Share only shows on a device that can share.
 */
export function InviteLinkActions({
  url,
  expiresAt,
  shareData,
  deleteDescription,
  onDelete,
}: {
  url: string;
  expiresAt: number;
  /** What the share sheet gets, besides `url`. */
  shareData: Pick<ShareData, "title" | "text">;
  deleteDescription: string;
  onDelete: () => void;
}) {
  // These buttons only render in the browser, after sign-in.
  const [shareable] = useState(canShare);

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <ConfirmButton
          label={m.groups.deleteLink}
          description={deleteDescription}
          icon={<Trash2 aria-hidden="true" />}
          text={m.groups.deleteShort}
          trigger={
            <Button
              variant="destructive"
              className={tile}
              aria-label={m.groups.deleteLink}
            />
          }
          onConfirm={onDelete}
        />
        <Button
          variant="outline"
          className={tile}
          aria-label={m.groups.copy}
          onClick={() => void copyLink(url)}
        >
          <Copy aria-hidden="true" />
          {m.groups.copyShort}
        </Button>
        {shareable && (
          <Button
            className={tile}
            onClick={() => void shareLink({ ...shareData, url })}
          >
            <ShareIcon />
            {m.groups.share}
          </Button>
        )}
      </div>
      <p className="pl-1 text-xs text-muted-foreground">
        {m.groups.linkExpires(formatDate(expiresAt))}
      </p>
    </div>
  );
}
