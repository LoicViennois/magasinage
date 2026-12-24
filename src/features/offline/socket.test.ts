import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { CONNECT_TIMEOUTS_MS, createPatientWebSocket } from "./socket";

/** Stands in for the browser's WebSocket: opens only when told to. */
class FakeWebSocket extends EventTarget {
  closed = false;

  open() {
    this.dispatchEvent(new Event("open"));
  }

  close() {
    this.closed = true;
    this.dispatchEvent(new Event("close"));
  }
}

function setUp({ online = true } = {}) {
  const { PatientWebSocket, status } = createPatientWebSocket(
    FakeWebSocket as unknown as typeof WebSocket,
    () => online,
  );
  const connect = () =>
    new PatientWebSocket("ws://test") as unknown as FakeWebSocket;
  return { connect, status };
}

describe("createPatientWebSocket", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("an attempt left without an answer is given up, later each time @UI-007", () => {
    const { connect } = setUp();
    const last = CONNECT_TIMEOUTS_MS[CONNECT_TIMEOUTS_MS.length - 1];
    for (const timeout of [...CONNECT_TIMEOUTS_MS, last]) {
      const socket = connect();
      vi.advanceTimersByTime(timeout - 1);
      expect(socket.closed).toBe(false);
      vi.advanceTimersByTime(1);
      expect(socket.closed).toBe(true);
    }
  });

  test("a connection that opened stays, and the next one starts afresh @UI-007", () => {
    const { connect, status } = setUp();
    connect();
    vi.advanceTimersByTime(CONNECT_TIMEOUTS_MS[0]);
    expect(status.givenUp).toBe(1);

    const socket = connect();
    socket.open();
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(socket.closed).toBe(false);
    expect(status.givenUp).toBe(0);
  });

  test("a connection the server closed is not counted as given up @UI-007", () => {
    const { connect, status } = setUp();
    connect().close();
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(status.givenUp).toBe(0);
  });

  test("a connection that opens although the browser says offline is noticed @UI-007", () => {
    const wrong = setUp({ online: false });
    wrong.connect().open();
    expect(wrong.status.openedOffline).toBe(true);

    const right = setUp({ online: true });
    right.connect().open();
    expect(right.status.openedOffline).toBe(false);
  });
});
