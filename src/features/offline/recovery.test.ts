import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  OFFLINE_DEBOUNCE_MS,
  RECOVERY_INITIAL_DELAY_MS,
  RECOVERY_MAX_DELAY_MS,
  RESUME_COOLDOWN_MS,
  fetchTokenWithRetry,
  watchOfflineState,
  watchRecovery,
} from "./recovery";
import type { TokenAttemptResult } from "./recovery";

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

class FakeWindow extends EventTarget {
  online = true;

  goOffline() {
    this.online = false;
    this.dispatchEvent(new Event("offline"));
  }

  goOnline() {
    this.online = true;
    this.dispatchEvent(new Event("online"));
  }

  pageshow() {
    this.dispatchEvent(new Event("pageshow"));
  }
}

describe("fetchTokenWithRetry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("retries transient token failures and returns once a token arrives @UI-007", async () => {
    const attempt = vi
      .fn<() => Promise<TokenAttemptResult>>()
      .mockResolvedValueOnce({ kind: "transient" })
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ kind: "token", token: "jwt-ok" });

    const promise = fetchTokenWithRetry(attempt, { delays: [400, 800] });
    await vi.advanceTimersByTimeAsync(1200);

    await expect(promise).resolves.toEqual({ kind: "token", token: "jwt-ok" });
    expect(attempt).toHaveBeenCalledTimes(3);
  });

  test("stops immediately without retrying when the server rejects auth (401/403) @UI-007", async () => {
    const attempt = vi
      .fn<() => Promise<TokenAttemptResult>>()
      .mockResolvedValue({ kind: "unauthorized" });

    const result = await fetchTokenWithRetry(attempt, { delays: [400, 800] });

    expect(result).toEqual({ kind: "unauthorized" });
    expect(attempt).toHaveBeenCalledOnce();
  });

  test("stops retrying when the device is offline @UI-007", async () => {
    const attempt = vi
      .fn<() => Promise<TokenAttemptResult>>()
      .mockResolvedValue({ kind: "transient" });

    const result = await fetchTokenWithRetry(attempt, {
      delays: [400, 800],
      isOnline: () => false,
    });

    expect(result).toEqual({ kind: "transient" });
    expect(attempt).toHaveBeenCalledOnce();
  });

  test("cancels pending retries when aborted @UI-007", async () => {
    const controller = new AbortController();
    const attempt = vi
      .fn<() => Promise<TokenAttemptResult>>()
      .mockResolvedValue({ kind: "transient" });

    const promise = fetchTokenWithRetry(attempt, {
      delays: [400, 800],
      signal: controller.signal,
    });
    await vi.advanceTimersByTimeAsync(100);
    controller.abort();

    await expect(promise).resolves.toEqual({ kind: "transient" });
    expect(attempt).toHaveBeenCalledOnce();
  });
});

describe("watchRecovery", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("retries with capped exponential backoff while visible and online @UI-007", () => {
    const doc = new FakeDocument();
    const win = new FakeWindow();
    const recover = vi.fn();

    const stop = watchRecovery({
      doc,
      win,
      isOnline: () => win.online,
      recover,
    });

    vi.advanceTimersByTime(RECOVERY_INITIAL_DELAY_MS - 1);
    expect(recover).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(recover).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(RECOVERY_INITIAL_DELAY_MS * 2);
    expect(recover).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(RECOVERY_INITIAL_DELAY_MS * 4);
    expect(recover).toHaveBeenCalledTimes(3);

    // Backoff stays capped at RECOVERY_MAX_DELAY_MS.
    vi.advanceTimersByTime(RECOVERY_MAX_DELAY_MS);
    expect(recover).toHaveBeenCalledTimes(4);

    stop();
    vi.advanceTimersByTime(RECOVERY_MAX_DELAY_MS * 2);
    expect(recover).toHaveBeenCalledTimes(4);
  });

  test("pauses while hidden or offline and retries immediately on resume signals @UI-007", () => {
    const doc = new FakeDocument();
    const win = new FakeWindow();
    const connection = new EventTarget();
    const recover = vi.fn();

    const stop = watchRecovery({
      doc,
      win,
      connection,
      isOnline: () => win.online,
      recover,
    });

    // Hidden: no retries while locked.
    doc.hide();
    vi.advanceTimersByTime(RECOVERY_MAX_DELAY_MS * 5);
    expect(recover).not.toHaveBeenCalled();

    // Foregrounded: retries immediately.
    doc.show();
    expect(recover).toHaveBeenCalledTimes(1);

    // Offline: pauses until online returns.
    win.goOffline();
    vi.advanceTimersByTime(RECOVERY_MAX_DELAY_MS * 5);
    expect(recover).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(RESUME_COOLDOWN_MS);
    win.goOnline();
    expect(recover).toHaveBeenCalledTimes(2);

    // Back-to-back connection change within cooldown is coalesced.
    connection.dispatchEvent(new Event("change"));
    expect(recover).toHaveBeenCalledTimes(2);

    // Later network handoff (Wi-Fi <-> 5G) triggers immediately.
    vi.advanceTimersByTime(RESUME_COOLDOWN_MS);
    connection.dispatchEvent(new Event("change"));
    expect(recover).toHaveBeenCalledTimes(3);

    // bfcache restore triggers immediately after cooldown.
    vi.advanceTimersByTime(RESUME_COOLDOWN_MS);
    win.pageshow();
    expect(recover).toHaveBeenCalledTimes(4);

    stop();
  });
});

describe("watchOfflineState", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("ignores brief offline flickers shorter than the debounce window @UI-007", () => {
    const win = new FakeWindow();
    const onChange = vi.fn();

    const stop = watchOfflineState({
      win,
      isOnline: () => win.online,
      onChange,
    });

    win.goOffline();
    vi.advanceTimersByTime(OFFLINE_DEBOUNCE_MS - 100);
    win.goOnline();
    vi.advanceTimersByTime(OFFLINE_DEBOUNCE_MS * 2);

    expect(onChange).not.toHaveBeenCalled();
    stop();
  });

  test("reports offline after debounce and recovers immediately on online @UI-007", () => {
    const win = new FakeWindow();
    const onChange = vi.fn();

    const stop = watchOfflineState({
      win,
      isOnline: () => win.online,
      onChange,
    });

    win.goOffline();
    vi.advanceTimersByTime(OFFLINE_DEBOUNCE_MS - 1);
    expect(onChange).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onChange).toHaveBeenCalledWith(false);

    win.goOnline();
    expect(onChange).toHaveBeenCalledWith(true);
    expect(onChange).toHaveBeenCalledTimes(2);

    stop();
  });
});
