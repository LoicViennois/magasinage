/**
 * Network resilience primitives kept free of React, Convex, and Better Auth
 * so every timing and recovery rule can be unit tested in isolation (spec UI-007).
 */

/**
 * Delays between retries when fetching a Convex auth token fails with a
 * transient error (network blip, radio wake-up, 5xx). Total span (6 s) stays
 * under RECONNECT_GRACE_MS so brief blips recover without dropping auth or flashing
 * the offline banner.
 */
export const TOKEN_RETRY_DELAYS_MS: ReadonlyArray<number> = [
  400, 800, 1600, 3200,
];

/** Initial backoff before retrying a dropped session or auth state. */
export const RECOVERY_INITIAL_DELAY_MS = 2000;

/** Cap on exponential backoff while the page stays open during an outage. */
export const RECOVERY_MAX_DELAY_MS = 10_000;

/**
 * Minimum gap between immediate retries triggered by resume events (e.g.
 * Android firing `online` and `navigator.connection` `change` back-to-back).
 */
export const RESUME_COOLDOWN_MS = 500;

/**
 * How long a browser `offline` event must persist before an already-open page
 * switches to offline mode, filtering out sub-second Wi-Fi/cellular handoffs.
 */
export const OFFLINE_DEBOUNCE_MS = 1200;

export type TokenAttemptResult =
  | { kind: "token"; token: string }
  | { kind: "unauthorized" }
  | { kind: "transient" };

export type VisibilitySource = Pick<
  Document,
  "visibilityState" | "addEventListener" | "removeEventListener"
>;

export type WindowResumeSource = Pick<
  Window,
  "addEventListener" | "removeEventListener"
>;

export type NetworkConnectionSource = Pick<
  EventTarget,
  "addEventListener" | "removeEventListener"
>;

/** Reads `navigator.connection` (Network Information API) when available. */
export function getNetworkConnection(
  nav: Navigator = navigator,
): NetworkConnectionSource | undefined {
  const conn: unknown = (nav as Navigator & { connection?: unknown })
    .connection;
  if (
    conn &&
    typeof conn === "object" &&
    "addEventListener" in conn &&
    "removeEventListener" in conn &&
    typeof conn.addEventListener === "function" &&
    typeof conn.removeEventListener === "function"
  ) {
    return conn as NetworkConnectionSource;
  }
  return undefined;
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Runs a token fetch with bounded retries on transient failures.
 * Stops immediately on a valid token, an explicit unauthorized response
 * (401/403), an aborted signal, or when the device reports itself offline.
 */
export async function fetchTokenWithRetry(
  attempt: () => Promise<TokenAttemptResult>,
  options: {
    delays?: ReadonlyArray<number>;
    isOnline?: () => boolean;
    signal?: AbortSignal;
    sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  } = {},
): Promise<TokenAttemptResult> {
  const {
    delays = TOKEN_RETRY_DELAYS_MS,
    isOnline = () => true,
    signal,
    sleep = abortableSleep,
  } = options;

  for (let i = 0; i <= delays.length; i++) {
    if (signal?.aborted) {
      return { kind: "transient" };
    }
    let result: TokenAttemptResult;
    try {
      result = await attempt();
    } catch {
      result = { kind: "transient" };
    }
    if (result.kind !== "transient") {
      return result;
    }
    if (i === delays.length || signal?.aborted || !isOnline()) {
      return result;
    }
    await sleep(delays[i], signal);
    if (signal?.aborted || !isOnline()) {
      return { kind: "transient" };
    }
  }
  return { kind: "transient" };
}

/**
 * Subscribes to signals that the device may have regained connectivity or
 * woken from sleep: foregrounding the page, restoring from bfcache, browser
 * `online`, or a Network Information API interface change (Wi-Fi <-> 5G).
 */
export function subscribeToResumeSignals(
  targets: {
    doc: VisibilitySource;
    win: WindowResumeSource;
    connection?: NetworkConnectionSource;
  },
  onResume: () => void,
): () => void {
  const { doc, win, connection } = targets;
  const triggerIfVisible = () => {
    if (doc.visibilityState === "visible") {
      onResume();
    }
  };
  doc.addEventListener("visibilitychange", triggerIfVisible);
  win.addEventListener("pageshow", triggerIfVisible);
  win.addEventListener("online", triggerIfVisible);
  connection?.addEventListener("change", triggerIfVisible);
  return () => {
    doc.removeEventListener("visibilitychange", triggerIfVisible);
    win.removeEventListener("pageshow", triggerIfVisible);
    win.removeEventListener("online", triggerIfVisible);
    connection?.removeEventListener("change", triggerIfVisible);
  };
}

/**
 * Retries `recover` with capped exponential backoff while the page is visible
 * and online, pausing when hidden or offline, and triggering immediately
 * (with backoff reset) on foregrounding, `pageshow`, `online`, or network
 * interface changes.
 */
export function watchRecovery({
  doc,
  win,
  connection,
  isOnline,
  recover,
  initialDelay = RECOVERY_INITIAL_DELAY_MS,
  maxDelay = RECOVERY_MAX_DELAY_MS,
  resumeCooldown = RESUME_COOLDOWN_MS,
  now = () => Date.now(),
}: {
  doc: VisibilitySource;
  win: WindowResumeSource;
  connection?: NetworkConnectionSource;
  isOnline: () => boolean;
  recover: () => void;
  initialDelay?: number;
  maxDelay?: number;
  resumeCooldown?: number;
  now?: () => number;
}): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let delay = initialDelay;
  let lastResumeAt = -Infinity;

  const stopTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  const schedule = () => {
    stopTimer();
    if (doc.visibilityState !== "visible" || !isOnline()) {
      return;
    }
    timer = setTimeout(() => {
      timer = undefined;
      if (doc.visibilityState !== "visible" || !isOnline()) {
        return;
      }
      recover();
      delay = Math.min(delay * 2, maxDelay);
      schedule();
    }, delay);
  };

  const onVisibilityOrOffline = () => {
    if (doc.visibilityState !== "visible" || !isOnline()) {
      stopTimer();
    }
  };

  const onResume = () => {
    if (doc.visibilityState !== "visible" || !isOnline()) {
      stopTimer();
      return;
    }
    const ts = now();
    if (ts - lastResumeAt < resumeCooldown) {
      return;
    }
    lastResumeAt = ts;
    stopTimer();
    delay = initialDelay;
    recover();
    delay = Math.min(delay * 2, maxDelay);
    schedule();
  };

  const unsubscribeResume = subscribeToResumeSignals(
    { doc, win, connection },
    onResume,
  );
  doc.addEventListener("visibilitychange", onVisibilityOrOffline);
  win.addEventListener("offline", onVisibilityOrOffline);

  schedule();

  return () => {
    stopTimer();
    unsubscribeResume();
    doc.removeEventListener("visibilitychange", onVisibilityOrOffline);
    win.removeEventListener("offline", onVisibilityOrOffline);
  };
}

/**
 * Watches browser `online`/`offline` transitions while debouncing drops to
 * offline so brief Wi-Fi/cellular handoffs do not lock the UI. Coming back
 * online is reported immediately.
 */
export function watchOfflineState({
  win,
  isOnline,
  onChange,
  debounceMs = OFFLINE_DEBOUNCE_MS,
}: {
  win: WindowResumeSource;
  isOnline: () => boolean;
  onChange: (online: boolean) => void;
  debounceMs?: number;
}): () => void {
  let reportedOnline = isOnline();
  let offlineTimer: ReturnType<typeof setTimeout> | undefined;

  const onOffline = () => {
    if (!reportedOnline || offlineTimer !== undefined) {
      return;
    }
    offlineTimer = setTimeout(() => {
      offlineTimer = undefined;
      if (!isOnline() && reportedOnline) {
        reportedOnline = false;
        onChange(false);
      }
    }, debounceMs);
  };

  const onOnline = () => {
    // Also sent by the app itself to make Convex reconnect.
    if (!isOnline()) {
      return;
    }
    clearTimeout(offlineTimer);
    offlineTimer = undefined;
    if (!reportedOnline) {
      reportedOnline = true;
      onChange(true);
    }
  };

  win.addEventListener("offline", onOffline);
  win.addEventListener("online", onOnline);

  return () => {
    clearTimeout(offlineTimer);
    win.removeEventListener("offline", onOffline);
    win.removeEventListener("online", onOnline);
  };
}
