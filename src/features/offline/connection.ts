/**
 * When a dropped connection to the server counts as lost, kept free of
 * React and Convex so it can be tested on its own (spec UI-007).
 */

/**
 * How long the connection to the server may drop before the app treats the
 * data as no longer live: it reconnects on its own after a short blip, and
 * a phone coming out of sleep or a launch on a slow link can take a few
 * seconds to get its session confirmed. Leaves the time to give up an attempt
 * without an answer and make a new one (socket.ts). A phone that says it has
 * no network (airplane mode) does not wait.
 */
export const RECONNECT_GRACE_MS = 10_000;

/** How often a connection that is down is asked to reconnect. */
export const RECONNECT_NUDGE_MS = 2000;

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

/**
 * Asks the connection to reconnect now, once the page is in view and again
 * every RECONNECT_NUDGE_MS for as long as `isDown()` says it is down. While
 * the phone is locked the connection keeps failing and its retries grow
 * further apart, so left alone it can take many seconds to come back after
 * the phone is unlocked, although the network is fine. Returns a function
 * that stops asking.
 */
export function keepReconnecting(
  doc: VisibilitySource,
  isDown: () => boolean,
  nudge: () => void,
  every = RECONNECT_NUDGE_MS,
) {
  let timer: ReturnType<typeof setInterval> | undefined;
  const ask = () => {
    if (isDown()) {
      nudge();
    }
  };
  const restart = () => {
    clearInterval(timer);
    if (doc.visibilityState === "visible") {
      ask();
      timer = setInterval(ask, every);
    } else {
      timer = undefined;
    }
  };
  doc.addEventListener("visibilitychange", restart);
  restart();
  return () => {
    clearInterval(timer);
    doc.removeEventListener("visibilitychange", restart);
  };
}
