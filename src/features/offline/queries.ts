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
import { queryKey, readQuery, writeQuery } from "./storage";

type Query = FunctionReference<"query">;

/** Whether the server has confirmed the session: queries can run. */
function useHasSession() {
  return useConvexAuth().isAuthenticated;
}

function subscribeToNetwork(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** False as soon as the phone says it has no network (airplane mode). */
function useOnline() {
  return useSyncExternalStore(
    subscribeToNetwork,
    () => navigator.onLine,
    () => true,
  );
}

/**
 * How long the connection to the server may drop before the app treats the
 * data as no longer live: it reconnects on its own after a short blip.
 */
export const RECONNECT_GRACE_MS = 2500;

/**
 * False once the connection to the server has been down for longer than
 * RECONNECT_GRACE_MS. The session stays confirmed while it is down, so the
 * session alone does not say that changes would reach the server.
 */
function useConnected() {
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
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (connected) {
      setLost(false);
      return;
    }
    const timer = setTimeout(() => setLost(true), RECONNECT_GRACE_MS);
    return () => clearTimeout(timer);
  }, [connected]);
  return !lost;
}

/**
 * Whether the data is live and the signed-in person can change it: the
 * server has confirmed the session and is reachable. False while the app
 * shows saved data, at launch or after the network dropped (spec UI-007).
 */
export function useIsLive() {
  const hasSession = useHasSession();
  const online = useOnline();
  const connected = useConnected();
  return hasSession && online && connected;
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
