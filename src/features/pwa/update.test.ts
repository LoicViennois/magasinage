import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  RETURN_CHECK_MIN_DELAY,
  UPDATE_CHECK_INTERVAL,
  applyWhenHidden,
  checkOnReturn,
  checkPeriodically,
  reloadOnControllerChange,
} from "./update";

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

describe("applyWhenHidden", () => {
  test("waits until nobody looks at the page to apply an update @UI-008", () => {
    const doc = new FakeDocument();
    const apply = vi.fn();

    applyWhenHidden(doc, apply);
    expect(apply).not.toHaveBeenCalled();

    doc.hide();
    expect(apply).toHaveBeenCalledOnce();

    // Applied once, even if the page is shown and hidden again meanwhile.
    doc.show();
    doc.hide();
    expect(apply).toHaveBeenCalledOnce();
  });

  test("applies an update right away when the page is already hidden @UI-008", () => {
    const doc = new FakeDocument();
    doc.visibilityState = "hidden";
    const apply = vi.fn();

    applyWhenHidden(doc, apply);
    expect(apply).toHaveBeenCalledOnce();
  });
});

describe("checkPeriodically", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("an app left open looks for a new version every hour, when online @UI-008", () => {
    const check = vi.fn();
    let online = true;

    const stop = checkPeriodically(check, () => online);
    expect(UPDATE_CHECK_INTERVAL).toBe(60 * 60 * 1000);
    expect(check).not.toHaveBeenCalled();

    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL);
    expect(check).toHaveBeenCalledOnce();

    online = false;
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL);
    expect(check).toHaveBeenCalledOnce();

    online = true;
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL);
    expect(check).toHaveBeenCalledTimes(2);

    stop();
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL);
    expect(check).toHaveBeenCalledTimes(2);
  });
});

describe("checkOnReturn", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("an app brought back to the foreground looks for a new version, at most every 5 minutes @UI-008", () => {
    const doc = new FakeDocument();
    const win = new EventTarget();
    const check = vi.fn();

    const stop = checkOnReturn({ doc, win, check, isOnline: () => true });
    expect(RETURN_CHECK_MIN_DELAY).toBe(5 * 60 * 1000);
    expect(check).not.toHaveBeenCalled();

    // Hiding the app is not a return.
    doc.hide();
    expect(check).not.toHaveBeenCalled();

    doc.show();
    expect(check).toHaveBeenCalledOnce();

    // Coming back again shortly after does not check again.
    doc.hide();
    vi.advanceTimersByTime(RETURN_CHECK_MIN_DELAY - 1);
    doc.show();
    expect(check).toHaveBeenCalledOnce();

    doc.hide();
    vi.advanceTimersByTime(1);
    doc.show();
    expect(check).toHaveBeenCalledTimes(2);

    stop();
    doc.hide();
    vi.advanceTimersByTime(RETURN_CHECK_MIN_DELAY);
    doc.show();
    expect(check).toHaveBeenCalledTimes(2);
  });

  test("an app that gets the network back looks for a new version @UI-008", () => {
    const doc = new FakeDocument();
    const win = new EventTarget();
    const check = vi.fn();
    let online = false;

    checkOnReturn({ doc, win, check, isOnline: () => online });

    // Brought back without network: nothing to check yet.
    doc.hide();
    doc.show();
    expect(check).not.toHaveBeenCalled();

    online = true;
    win.dispatchEvent(new Event("online"));
    expect(check).toHaveBeenCalledOnce();
  });

  test("a hidden app does not look for a new version when the network comes back @UI-008", () => {
    const doc = new FakeDocument();
    doc.visibilityState = "hidden";
    const win = new EventTarget();
    const check = vi.fn();

    checkOnReturn({ doc, win, check, isOnline: () => true });
    win.dispatchEvent(new Event("online"));
    expect(check).not.toHaveBeenCalled();
  });
});

describe("reloadOnControllerChange", () => {
  test("reloads when a new service worker takes control of an already-controlled page @UI-008", () => {
    const doc = new FakeDocument();
    const sw = new EventTarget();
    const reload = vi.fn();

    reloadOnControllerChange({
      doc,
      serviceWorker: sw,
      hadController: true,
      reload,
    });

    sw.dispatchEvent(new Event("controllerchange"));
    expect(reload).toHaveBeenCalledOnce();
  });

  test("retries the reload when returning to the foreground if a hidden reload did not unload the page @UI-008", () => {
    const doc = new FakeDocument();
    doc.visibilityState = "hidden";
    const sw = new EventTarget();
    const reload = vi.fn();

    reloadOnControllerChange({
      doc,
      serviceWorker: sw,
      hadController: true,
      reload,
    });

    // The worker activated while the phone was locked or the app was hidden.
    sw.dispatchEvent(new Event("controllerchange"));
    expect(reload).toHaveBeenCalledOnce();

    // If Android froze the page and dropped the background reload, coming back
    // to the foreground reloads immediately instead of showing the old version.
    doc.show();
    expect(reload).toHaveBeenCalledTimes(2);

    // Only retries once on return.
    doc.hide();
    doc.show();
    expect(reload).toHaveBeenCalledTimes(2);
  });

  test("does not reload on the first service worker installation @UI-008", () => {
    const doc = new FakeDocument();
    const sw = new EventTarget();
    const reload = vi.fn();

    reloadOnControllerChange({
      doc,
      serviceWorker: sw,
      hadController: false,
      reload,
    });

    sw.dispatchEvent(new Event("controllerchange"));
    expect(reload).not.toHaveBeenCalled();
  });
});
