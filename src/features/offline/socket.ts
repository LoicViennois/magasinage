/**
 * The WebSocket Convex connects with, made for phones. Free of React and
 * Convex, so it can be tested on its own (spec UI-007).
 */

/**
 * How long an attempt to connect may stay without an answer, attempt after
 * attempt. While the network settles (Wi-Fi to mobile, VPN waking up), an
 * attempt can be lost: the browser then waits for minutes and Convex for one,
 * although a new attempt would go through at once. The wait grows, so that a
 * link that is only slow gets there in the end.
 */
export const CONNECT_TIMEOUTS_MS: ReadonlyArray<number> = [
  3000, 6000, 12_000, 24_000,
];

/** What the app knows of its connection beyond what Convex reports. */
export type SocketStatus = {
  /** Attempts given up since the last one that went through. */
  givenUp: number;
  /**
   * The current connection opened while the browser said there was no
   * network: the browser is wrong (some phones, behind a VPN).
   */
  openedOffline: boolean;
};

export function createPatientWebSocket(
  Base: typeof WebSocket,
  isOnline: () => boolean,
) {
  const status: SocketStatus = { givenUp: 0, openedOffline: false };

  class PatientWebSocket extends Base {
    constructor(url: string | URL, protocols?: string | Array<string>) {
      super(url, protocols);
      const timeout =
        CONNECT_TIMEOUTS_MS[
          Math.min(status.givenUp, CONNECT_TIMEOUTS_MS.length - 1)
        ];
      const timer = setTimeout(() => {
        status.givenUp += 1;
        // Reported as a failed connection: Convex tries again.
        this.close();
      }, timeout);
      this.addEventListener("open", () => {
        clearTimeout(timer);
        status.givenUp = 0;
        status.openedOffline = !isOnline();
      });
      this.addEventListener("close", () => clearTimeout(timer));
    }
  }

  return { PatientWebSocket: PatientWebSocket, status };
}

const browser =
  typeof window === "undefined"
    ? undefined
    : createPatientWebSocket(window.WebSocket, () => navigator.onLine);

/** Undefined on the server, which opens no connection. */
export const webSocketConstructor = browser?.PatientWebSocket;

export const connectionOpenedOffline = () =>
  browser?.status.openedOffline ?? false;
