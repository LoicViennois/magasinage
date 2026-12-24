/**
 * Sends the waiting changes, one after the other, in the order they were
 * made (spec OFF-002). Free of React and Convex, so it can be tested on its
 * own.
 */
import { getAppError } from "#/lib/errors";
import { isWorthReporting, resolveArgs } from "./changes";
import type { Change, RefusalCode } from "./changes";
import type { Outbox } from "./outbox";

/** The server allows bursts, then two changes a second. */
export const RATE_LIMIT_WAIT_MS = 2000;
/** Attempts at a change the server fails on without saying why. */
export const MAX_ATTEMPTS = 5;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Resolves to "done" once nothing is left to send, "stopped" when `isStopped`
 * says so, or "signedOut" when the server does not know the session (yet).
 *
 * `send` waits for the network by itself and does not fail for lack of it. It
 * may be called twice for the same change (network lost before the answer,
 * two tabs open): the server applies it once.
 */
export async function sendChanges({
  outbox,
  userId,
  send,
  isStopped = () => false,
  wait = sleep,
}: {
  outbox: Outbox;
  userId: string;
  send: (
    change: Change,
    args: Record<string, unknown>,
  ) => Promise<string | null>;
  isStopped?: () => boolean;
  wait?: (ms: number) => Promise<void>;
}): Promise<"done" | "stopped" | "signedOut"> {
  let attempts = 0;
  while (!isStopped()) {
    const { changes, ids } = outbox.getSnapshot();
    const change = changes.find((c) => c.userId === userId);
    if (!change) {
      return "done";
    }
    const args = resolveArgs(change.args, ids);
    if (!args) {
      // About something the server refused to create, already reported.
      outbox.refuse(change.id, null);
      continue;
    }
    outbox.setSending(change.id);
    try {
      const result = await send(change, { ...args, changeId: change.id });
      outbox.settle(change.id, result);
      attempts = 0;
    } catch (error) {
      const refusal = getAppError(error);
      const code: RefusalCode = refusal?.code ?? "unknown";
      if (code === "UNAUTHENTICATED") {
        return "signedOut";
      }
      if (code === "RATE_LIMITED") {
        await wait(RATE_LIMIT_WAIT_MS);
        continue;
      }
      if (code === "unknown" && ++attempts < MAX_ATTEMPTS) {
        await wait(1000 * 2 ** attempts);
        continue;
      }
      attempts = 0;
      outbox.refuse(
        change.id,
        isWorthReporting(change.name, code)
          ? {
              id: change.id,
              userId,
              title: change.title,
              code,
              reason: refusal?.reason,
            }
          : null,
      );
    } finally {
      outbox.doneSending(change.id);
    }
  }
  return "stopped";
}
