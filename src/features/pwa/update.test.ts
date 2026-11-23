import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  UPDATE_CHECK_INTERVAL,
  applyWhenHidden,
  checkPeriodically,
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
