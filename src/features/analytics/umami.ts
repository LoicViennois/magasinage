/**
 * Umami analytics (spec UI-017). The URLs of this app carry private group ids
 * and invite, sign-up and reset tokens: none of them may be sent.
 *
 * vite.config.ts imports this file to build the inline script of the page,
 * so it cannot use the `#/` aliases.
 */

export const AUTO_RELOAD_KEY = "umami:auto-reload";

/**
 * The URL without its query and hash, and with every private part of its path
 * masked. A segment that is not the name of a page is masked too, so that a
 * mistyped link or a new route never sends a token. A URL of another site is
 * returned as is; a path (Umami strips the origin of same-origin referrers)
 * stays a path.
 *
 * The page runs this function from its source text: it must not use anything
 * declared outside of it.
 */
export function sanitizeUrl(value: string, origin: string): string {
  const pages = [
    "account",
    "app-shell",
    "catalog",
    "forgot-password",
    "groups",
    "invite",
    "login",
    "offline",
    "reimbursements",
    "reset-password",
    "setup",
    "signup",
  ];
  if (!value) return "";
  // `//invite/x` is a path of this site here, not another host.
  const isPath = value.charAt(0) === "/";
  let url: URL;
  try {
    url = new URL(isPath ? origin + value : value, origin);
  } catch {
    return "";
  }
  if (url.origin !== origin) return value;
  const segments = url.pathname.split("/").filter(Boolean);
  const masked = segments.map((segment, index) => {
    const parent = (segments[index - 1] || "").toLowerCase();
    if (parent === "groups") return ":id";
    if (parent === "invite" || parent === "signup") return ":token";
    return pages.indexOf(segment.toLowerCase()) >= 0 ? segment : ":redacted";
  });
  return (isPath ? "" : origin) + "/" + masked.join("/");
}

/**
 * Defines `window.umamiBeforeSend`, which Umami calls with everything it is
 * about to send. Also run from its source text, like `sanitizeUrl`.
 */
function installBeforeSend(
  sanitize: typeof sanitizeUrl,
  autoReloadKey: string,
) {
  const dataset = document.documentElement.dataset;
  try {
    if (sessionStorage.getItem(autoReloadKey) !== null) {
      sessionStorage.removeItem(autoReloadKey);
      dataset.autoReload = "";
    }
  } catch {
    // Storage blocked: an automatic reload counts as a page view.
  }
  Object.assign(window, {
    umamiBeforeSend(type: string, payload: Record<string, unknown>) {
      // The page view of a reload the app did itself (see register.ts).
      if (
        type === "event" &&
        !payload.name &&
        dataset.autoReload !== undefined
      ) {
        delete dataset.autoReload;
        return false;
      }
      const safe = { ...payload };
      for (const key of ["url", "referrer"]) {
        const value = safe[key];
        if (typeof value === "string") {
          safe[key] = sanitize(value, location.origin);
        }
      }
      return safe;
    },
  });
}

/** The script to run in the page before the tracker loads. */
export function umamiInlineScript() {
  return `(${installBeforeSend.toString()})(${sanitizeUrl.toString()},${JSON.stringify(AUTO_RELOAD_KEY)})`;
}

/** Tells the next page load that the app reloaded by itself. */
export function markAutoReload(storage: Pick<Storage, "setItem">) {
  try {
    storage.setItem(AUTO_RELOAD_KEY, "1");
  } catch {
    // Storage blocked.
  }
}

/**
 * The tracker, rendered after the inline script in the <head>, only in Vercel
 * production builds (see __root.tsx).
 */
export const umamiTracker = {
  src: "https://track.loicviennois.com/script.js",
  defer: true,
  "data-website-id": "dd80e65d-fa99-4d6a-98bd-8bc28d023a10",
  "data-domains": "magasinage.loicviennois.com",
  "data-performance": "true",
  "data-do-not-track": "true",
  "data-exclude-search": "true",
  "data-before-send": "umamiBeforeSend",
};
