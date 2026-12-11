/**
 * Scheduling of app updates, kept free of the service worker so it can be
 * tested on its own. See register.ts for how they are wired.
 */

// Long-lived sessions (an installed app left open) only look for a new
// service worker on navigation, so check periodically too.
export const UPDATE_CHECK_INTERVAL = 60 * 60 * 1000;

type VisibilitySource = Pick<
  Document,
  "visibilityState" | "addEventListener" | "removeEventListener"
>;

/**
 * Calls `apply` once, as soon as nobody is looking at the page: another
 * tab, the app sent to the background, the phone locked. Right away if the
 * page is already hidden.
 */
export function applyWhenHidden(doc: VisibilitySource, apply: () => void) {
  const onChange = () => {
    if (doc.visibilityState === "hidden") {
      doc.removeEventListener("visibilitychange", onChange);
      apply();
    }
  };
  doc.addEventListener("visibilitychange", onChange);
  onChange();
}

/** Calls `check` every hour while online. Returns a function that stops. */
export function checkPeriodically(
  check: () => void,
  isOnline: () => boolean,
  interval = UPDATE_CHECK_INTERVAL,
) {
  const id = setInterval(() => {
    if (isOnline()) check();
  }, interval);
  return () => clearInterval(id);
}

// Each check is a request for sw.js: going back and forth between apps
// should not repeat it.
export const RETURN_CHECK_MIN_DELAY = 5 * 60 * 1000;

/**
 * Calls `check` when the app comes back to the foreground or gets the
 * network back, at most once every 5 minutes. An installed app resumed from
 * the background does not navigate, and its timers are frozen while hidden,
 * so without this it would rarely look for a new version. Returns a function
 * that stops.
 */
export function checkOnReturn({
  doc,
  win,
  check,
  isOnline,
  minDelay = RETURN_CHECK_MIN_DELAY,
}: {
  doc: VisibilitySource;
  win: Pick<Window, "addEventListener" | "removeEventListener">;
  check: () => void;
  isOnline: () => boolean;
  minDelay?: number;
}) {
  let lastCheck = -Infinity;
  const onReturn = () => {
    if (doc.visibilityState !== "visible" || !isOnline()) return;
    const now = Date.now();
    if (now - lastCheck < minDelay) return;
    lastCheck = now;
    check();
  };
  doc.addEventListener("visibilitychange", onReturn);
  win.addEventListener("online", onReturn);
  return () => {
    doc.removeEventListener("visibilitychange", onReturn);
    win.removeEventListener("online", onReturn);
  };
}

/**
 * Reloads the page when a new service worker replaces the active one. On
 * Android, `location.reload()` called while a WebAPK is hidden/frozen can be
 * dropped by the OS, leaving the old version in memory on the next open: if
 * the controller changed while hidden and the page later becomes visible
 * without having unloaded, reload immediately on return.
 */
export function reloadOnControllerChange({
  doc,
  serviceWorker,
  hadController,
  reload,
}: {
  doc: VisibilitySource;
  serviceWorker: Pick<
    ServiceWorkerContainer,
    "addEventListener" | "removeEventListener"
  >;
  hadController: boolean;
  reload: () => void;
}) {
  if (!hadController) {
    return () => {};
  }
  let armedReturnReload = false;
  const onVisible = () => {
    if (doc.visibilityState === "visible") {
      armedReturnReload = false;
      doc.removeEventListener("visibilitychange", onVisible);
      reload();
    }
  };
  const onControllerChange = () => {
    if (doc.visibilityState === "hidden" && !armedReturnReload) {
      armedReturnReload = true;
      doc.addEventListener("visibilitychange", onVisible);
    }
    reload();
  };
  serviceWorker.addEventListener("controllerchange", onControllerChange);
  return () => {
    serviceWorker.removeEventListener("controllerchange", onControllerChange);
    doc.removeEventListener("visibilitychange", onVisible);
  };
}
