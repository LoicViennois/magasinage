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
