import { useEffect, useState } from "react";
import { CloudOff } from "lucide-react";
import { appConfig } from "#/config";
import { m } from "#/i18n";
import { watchConnectionLoss } from "./connection";
import { useIsLive, useOnline } from "./queries";
import { lastSyncedAt } from "./storage";

/**
 * Says that the page shows the data saved on the device, from when, and
 * that it cannot be changed until the server answers (spec UI-007).
 */
export function OfflineBanner() {
  const live = useIsLive();
  const online = useOnline();
  const [late, setLate] = useState(false);

  useEffect(() => {
    if (live) {
      setLate(false);
      return;
    }
    if (!online) {
      setLate(true);
      return;
    }
    // A normal launch confirms the session within a second or two: the
    // banner only shows when it takes longer, counting the time the page is
    // in view, or right away once the phone stays offline.
    return watchConnectionLoss(document, () => setLate(true));
  }, [live, online]);

  if (live || !late) {
    return null;
  }
  const syncedAt = lastSyncedAt();
  return (
    <p
      role="status"
      className="mb-6 flex items-start gap-2 rounded-2xl bg-citron px-4 py-2.5 text-sm font-medium text-citron-foreground"
    >
      <CloudOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>
        {syncedAt === undefined
          ? m.offline.bannerNoDate
          : m.offline.banner(
              new Intl.DateTimeFormat(appConfig.locale, {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(syncedAt),
            )}
      </span>
    </p>
  );
}
