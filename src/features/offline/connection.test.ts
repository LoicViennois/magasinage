import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  RECONNECT_GRACE_MS,
  RECONNECT_NUDGE_MS,
  keepReconnecting,
  watchConnectionLoss,
} from "./connection";

/** Stands in for `document`: only its visibility matters here. */
class FakeDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";

  hide() {
    this.visibilityState = "hidden";
    this.dispatchEvent(new Event("visibilitychange"));
  }

  show() {
    this.visibilityState = "visible";
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

describe("watchConnectionLoss", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("a connection down for longer than the grace period is lost @UI-007", () => {
    const doc = new FakeDocument();
    const onLost = vi.fn();

    watchConnectionLoss(doc, onLost);
    vi.advanceTimersByTime(RECONNECT_GRACE_MS - 1);
    expect(onLost).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onLost).toHaveBeenCalledOnce();
  });

  test("the time the phone spends locked does not count @UI-007", () => {
    const doc = new FakeDocument();
    const onLost = vi.fn();

    // The phone is locked, the connection drops, and an hour later the
    // phone is unlocked: the app gets the time to reconnect.
    doc.hide();
    watchConnectionLoss(doc, onLost);
    vi.advanceTimersByTime(60 * 60 * 1000);
    doc.show();
    vi.advanceTimersByTime(RECONNECT_GRACE_MS - 1);
    expect(onLost).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onLost).toHaveBeenCalledOnce();
  });

  test("locking the phone during the grace period starts it over @UI-007", () => {
    const doc = new FakeDocument();
    const onLost = vi.fn();

    watchConnectionLoss(doc, onLost);
    vi.advanceTimersByTime(RECONNECT_GRACE_MS - 1);
    doc.hide();
    vi.advanceTimersByTime(RECONNECT_GRACE_MS);
    doc.show();
    vi.advanceTimersByTime(RECONNECT_GRACE_MS - 1);
    expect(onLost).not.toHaveBeenCalled();
  });

  test("stops watching once the connection is back @UI-007", () => {
    const doc = new FakeDocument();
    const onLost = vi.fn();

    const stop = watchConnectionLoss(doc, onLost);
    stop();
    doc.hide();
    doc.show();
    vi.advanceTimersByTime(RECONNECT_GRACE_MS * 2);
    expect(onLost).not.toHaveBeenCalled();
  });
});

describe("keepReconnecting", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("a phone unlocked with the connection down asks it to reconnect at once @UI-007", () => {
    const doc = new FakeDocument();
    const nudge = vi.fn();

    // Locked, the connection drops and its retries grow further apart.
    doc.hide();
    keepReconnecting(doc, () => true, nudge);
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(nudge).not.toHaveBeenCalled();

    doc.show();
    expect(nudge).toHaveBeenCalledOnce();
  });

  test("keeps asking while the connection stays down with the page in view @UI-007", () => {
    const doc = new FakeDocument();
    const nudge = vi.fn();

    keepReconnecting(doc, () => true, nudge);
    expect(nudge).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(RECONNECT_NUDGE_MS * 3);
    expect(nudge).toHaveBeenCalledTimes(4);
  });

  test("leaves a connection that is up alone @UI-007", () => {
    const doc = new FakeDocument();
    const nudge = vi.fn();

    keepReconnecting(doc, () => false, nudge);
    doc.hide();
    doc.show();
    vi.advanceTimersByTime(RECONNECT_NUDGE_MS * 3);
    expect(nudge).not.toHaveBeenCalled();
  });

  test("stops once told to stop @UI-007", () => {
    const doc = new FakeDocument();
    const nudge = vi.fn();

    const stop = keepReconnecting(doc, () => true, nudge);
    nudge.mockClear();
    stop();
    doc.hide();
    doc.show();
    vi.advanceTimersByTime(RECONNECT_NUDGE_MS * 3);
    expect(nudge).not.toHaveBeenCalled();
  });
});
