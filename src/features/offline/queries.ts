/**
 * Queries of the signed-in pages. Those pages render before Convex has
 * confirmed the session, and even without network (spec UI-007), so their
 * queries wait for the session instead of running signed out and failing.
 *
 * - useSessionQuery: live data once the session is confirmed.
 * - useCachedQuery: the same, and until then the last result saved on the
 *   device, for what a page shows first (groups, the list).
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  useConvex,
  useConvexAuth,
  usePaginatedQuery,
  useQuery,
} from "convex/react";
import type { OptionalRestArgsOrSkip } from "convex/react";
import { getFunctionName } from "convex/server";
import type { FunctionReference, FunctionReturnType } from "convex/server";
import type { Value } from "convex/values";
import { keepReconnecting, watchConnectionLoss } from "./connection";
import {
  getNetworkConnection,
  subscribeToResumeSignals,
  watchOfflineState,
} from "./recovery";
import { queryKey, readQuery, writeQuery } from "./storage";

type Query = FunctionReference<"query">;

/** Whether the server has confirmed the session: queries can run. */
function useHasSession() {
  return useConvexAuth().isAuthenticated;
}

/**
 * False while the phone says it has no network (airplane mode). Drops from
 * online to offline are debounced so a sub-second Wi-Fi/cellular handoff does
 * not flash the banner or lock the list; opening already offline reports false
 * right away, and coming back online reports true right away.
 */
export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    return watchOfflineState({
      win: window,
      isOnline: () => navigator.onLine,
      onChange: setOnline,
    });
  }, []);
  return online;
}

/**
 * False once the server has been out of reach for longer than
 * RECONNECT_GRACE_MS with the page in view (see watchConnectionLoss): the
 * phone has no network, or the connection to the server is down. The
 * session stays confirmed meanwhile, so it does not say on its own that
 * changes would reach the server. A phone coming out of sleep reconnects
 * within that time, without the app going read-only.
 */
function useReachable() {
  const online = useOnline();
  const convex = useConvex();
  const subscribe = useCallback(
    (onChange: () => void) => convex.subscribeToConnectionState(onChange),
    [convex],
  );
  const connected = useSyncExternalStore(
    subscribe,
    () => convex.connectionState().isWebSocketConnected,
    () => true,
  );
  const up = online && connected;
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (up) {
      setLost(false);
      return;
    }
    return watchConnectionLoss(document, () => setLost(true));
  }, [up]);
  // No network at all needs no waiting, as for the banner.
  return online && !lost;
}

/**
 * Brings the connection to the server back as soon as the phone is in
 * hand again. Convex waits longer and longer between retries while it
 * cannot connect, as it cannot while the phone is locked, and only skips
 * the wait when the browser reports that the network came back: ask it
 * the same way. Mounted once, by the signed-in pages' layout.
 */
export function useReconnectOnReturn() {
  const convex = useConvex();
  useEffect(() => {
    const nudge = () => {
      if (!convex.connectionState().isWebSocketConnected && navigator.onLine) {
        window.dispatchEvent(new Event("online"));
      }
    };
    const stopLoop = keepReconnecting(
      document,
      () => !convex.connectionState().isWebSocketConnected,
      nudge,
    );
    // Also nudge on bfcache restores and Android Wi-Fi <-> cellular handoffs.
    const stopResume = subscribeToResumeSignals(
      {
        doc: document,
        win: window,
        connection: getNetworkConnection(),
      },
      nudge,
    );
    return () => {
      stopLoop();
      stopResume();
    };
  }, [convex]);
}

/**
 * Whether the data is live and the signed-in person can change it: the
 * server has confirmed the session and is reachable. False while the app
 * shows saved data, at launch or after the network dropped (spec UI-007).
 */
export function useIsLive() {
  const hasSession = useHasSession();
  const reachable = useReachable();
  return hasSession && reachable;
}

// Queries wait for the session only: a dropped connection keeps them
// subscribed, and Convex resumes them when it comes back.
function argsOrSkip<TQuery extends Query>(
  live: boolean,
  args: OptionalRestArgsOrSkip<TQuery>,
): OptionalRestArgsOrSkip<TQuery> {
  return live ? args : (["skip"] as OptionalRestArgsOrSkip<TQuery>);
}

export function useSessionQuery<TQuery extends Query>(
  query: TQuery,
  ...args: OptionalRestArgsOrSkip<TQuery>
): FunctionReturnType<TQuery> | undefined {
  return useQuery(query, ...argsOrSkip(useHasSession(), args));
}

export function useCachedQuery<TQuery extends Query>(
  query: TQuery,
  ...args: OptionalRestArgsOrSkip<TQuery>
): FunctionReturnType<TQuery> | undefined {
  const live = useSessionQuery(query, ...args);
  const queryArgs: Record<string, Value> | "skip" = args[0] ?? {};
  const key =
    queryArgs === "skip"
      ? undefined
      : queryKey(getFunctionName(query), queryArgs);
  const saved = useMemo(
    () => (key === undefined ? undefined : readQuery(key)),
    [key],
  );
  // The latest result shown, kept when the session drops while the page
  // is open, instead of going back to what was saved when it opened.
  const latest = useRef<{
    key: string;
    value: FunctionReturnType<TQuery>;
  }>(undefined);
  if (key !== undefined && live !== undefined) {
    latest.current = { key, value: live };
  }
  useEffect(() => {
    if (key !== undefined && live !== undefined) {
      writeQuery(key, live);
    }
  }, [key, live]);
  if (live !== undefined) {
    return live;
  }
  const shown = latest.current;
  return shown !== undefined && shown.key === key ? shown.value : saved;
}

export const useSessionPaginatedQuery: typeof usePaginatedQuery = (
  query,
  args,
  options,
) => usePaginatedQuery(query, useHasSession() ? args : "skip", options);
