import { useEffect, useState } from "react";
import { CloudOff, CloudUpload } from "lucide-react";
import { appConfig } from "#/config";
import { m } from "#/i18n";
import { watchConnectionLoss } from "./connection";
import { useIsLive, useReachable } from "./queries";
import { lastSyncedAt } from "./storage";
import { useOutboxStatus } from "./use-outbox";

/** Sending takes a moment on every change: only a longer one is shown, in ms. */
const SHOW_SENDING_AFTER_MS = 3000;

/**
 * Says that the page shows the data saved on the device, from when (spec
 * UI-007), and how many changes wait to be sent (OFF-002).
 */
export function OfflineBanner() {
  const live = useIsLive();
  const reachable = useReachable();
  const { waiting } = useOutboxStatus();
  const [late, setLate] = useState(false);

  useEffect(() => {
    if (live) {
      setLate(false);
      return;
    }
    if (!reachable) {
      setLate(true);
      return;
    }
    // A normal launch confirms the session within a second or two: the
    // banner only shows when it takes longer, counting the time the page is
    // in view, or right away once the server is known to be out of reach.
    return watchConnectionLoss(document, () => setLate(true));
  }, [live, reachable]);

  const sending = live && waiting > 0;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!sending) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), SHOW_SENDING_AFTER_MS);
    return () => clearTimeout(timer);
  }, [sending]);

  if (sending && slow) {
    return (
      <Banner icon={<CloudUpload aria-hidden="true" />}>
        {m.offline.sending(waiting)}
      </Banner>
    );
  }
  if (live || !late) {
    return null;
  }
  const syncedAt = lastSyncedAt();
  return (
    <Banner icon={<CloudOff aria-hidden="true" />}>
      {syncedAt === undefined
        ? m.offline.bannerNoDate
        : m.offline.banner(
            new Intl.DateTimeFormat(appConfig.locale, {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(syncedAt),
          )}{" "}
      {waiting > 0 ? m.offline.waiting(waiting) : m.offline.willSend}
    </Banner>
  );
}

function Banner({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <p
      role="status"
      className="mb-6 flex items-start gap-2 rounded-2xl bg-citron px-4 py-2.5 text-sm font-medium text-citron-foreground [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0"
    >
      {icon}
      <span>{children}</span>
    </p>
  );
}
