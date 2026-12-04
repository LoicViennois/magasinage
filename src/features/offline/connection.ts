/**
 * When a dropped connection to the server counts as lost, kept free of
 * React and Convex so it can be tested on its own (spec UI-007).
 */

/**
 * How long the connection to the server may drop before the app treats the
 * data as no longer live: it reconnects on its own after a short blip.
 */
export const RECONNECT_GRACE_MS = 2500;

type VisibilitySource = Pick<
  Document,
  "visibilityState" | "addEventListener" | "removeEventListener"
>;

/**
 * Call while the connection is down: calls `onLost` once it has stayed down
 * for `grace` ms with the page in view. A locked phone or an app in the
 * background closes its connection and freezes its timers, so that time
 * does not count, and the grace period starts over when the page is shown
 * again. Returns a function that stops watching, for when it is back.
 */
export function watchConnectionLoss(
  doc: VisibilitySource,
  onLost: () => void,
  grace = RECONNECT_GRACE_MS,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const restart = () => {
    clearTimeout(timer);
    timer =
      doc.visibilityState === "visible" ? setTimeout(onLost, grace) : undefined;
  };
  doc.addEventListener("visibilitychange", restart);
  restart();
  return () => {
    clearTimeout(timer);
    doc.removeEventListener("visibilitychange", restart);
  };
}
