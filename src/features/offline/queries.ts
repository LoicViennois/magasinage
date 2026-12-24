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
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import {
  useConvex,
  useConvexAuth,
  usePaginatedQuery,
  useQuery,
} from "convex/react";
import type {
  ConvexReactClient,
  OptionalRestArgsOrSkip,
  PaginatedQueryArgs,
  PaginatedQueryItem,
  PaginatedQueryReference,
} from "convex/react";
import { getFunctionName } from "convex/server";
import type { FunctionReference, FunctionReturnType } from "convex/server";
import type { Value } from "convex/values";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { keepReconnecting, watchConnectionLoss } from "./connection";
import {
  getNetworkConnection,
  subscribeToResumeSignals,
  watchOfflineState,
} from "./recovery";
import { connectionOpenedOffline } from "./socket";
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
function useOnline() {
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

const ReachableContext = createContext(true);

/**
 * Tells the pages whether the server is within reach. Watched in one place
 * for as long as the app is open: a page opened while the connection is down
 * knows it at once.
 */
export function ReachabilityProvider({ children }: { children: ReactNode }) {
  return createElement(
    ReachableContext.Provider,
    { value: useWatchReachable() },
    children,
  );
}

/**
 * False once the server has been out of reach for longer than
 * RECONNECT_GRACE_MS with the page in view (see watchConnectionLoss): the
 * phone has no network, or the connection to the server is down. The
 * session stays confirmed meanwhile, so it does not say on its own that
 * changes would reach the server. A phone coming out of sleep reconnects
 * within that time, without the app going read-only.
 */
export function useReachable() {
  return useContext(ReachableContext);
}

function useWatchReachable() {
  const online = useOnline();
  const convex = useConvex();
  const subscribe = useCallback(
    (onChange: () => void) => convex.subscribeToConnectionState(onChange),
    [convex],
  );
  const connection = useSyncExternalStore(
    subscribe,
    () =>
      !convex.connectionState().isWebSocketConnected
        ? "down"
        : connectionOpenedOffline()
          ? "openedOffline"
          : "up",
    () => "up",
  );
  // A connection made while the browser says there is no network proves it
  // wrong.
  const hasNetwork = online || connection === "openedOffline";
  const up = hasNetwork && connection !== "down";
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (up) {
      setLost(false);
      return;
    }
    return watchConnectionLoss(document, () => setLost(true));
  }, [up]);
  // No network at all needs no waiting.
  return hasNetwork && !lost;
}

/**
 * Brings the connection to the server back as soon as the phone is in
 * hand again. Convex waits longer and longer between retries while it
 * cannot connect, as it cannot while the phone is locked, and only skips
 * the wait when the browser reports that the network came back: ask it
 * the same way. Also when the browser says there is no network, which some
 * phones do wrongly: an attempt costs nothing then. Mounted once, by the
 * signed-in pages' layout.
 */
export function useReconnectOnReturn() {
  const convex = useConvex();
  useEffect(() => {
    const isDown = () => !convex.connectionState().isWebSocketConnected;
    // The event sent here is itself a resume signal: do not answer it.
    let asking = false;
    const nudge = () => {
      if (asking || !isDown()) {
        return;
      }
      asking = true;
      window.dispatchEvent(new Event("online"));
      asking = false;
    };
    const stopLoop = keepReconnecting(document, isDown, nudge);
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

/** The saved results a page on screen keeps up to date by itself. */
const keptUpToDate = new Map<string, number>();

/** Saves each new result of a query on the device. */
function useSaved(key: string | undefined, live: Value | undefined) {
  useEffect(() => {
    if (key !== undefined && live !== undefined) {
      writeQuery(key, live);
    }
  }, [key, live]);
  const isLive = live !== undefined;
  useEffect(() => {
    if (key === undefined || !isLive) {
      return;
    }
    keptUpToDate.set(key, (keptUpToDate.get(key) ?? 0) + 1);
    return () => void keptUpToDate.set(key, (keptUpToDate.get(key) ?? 1) - 1);
  }, [key, isLive]);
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
  useSaved(key, live);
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

/** Saved entries of a paginated query: enough to look back without network. */
const MAX_SAVED_ENTRIES = 200;

/** Like useCachedQuery, for a paginated query: its first entries are saved. */
export function useCachedPaginatedQuery<TQuery extends PaginatedQueryReference>(
  query: TQuery,
  args: PaginatedQueryArgs<TQuery>,
  options: { initialNumItems: number },
) {
  type Items = Array<PaginatedQueryItem<TQuery>>;
  const live = useSessionPaginatedQuery(query, args, options);
  const loaded = live.status !== "LoadingFirstPage";
  const key = queryKey(getFunctionName(query), args as Record<string, Value>);
  const saved = useMemo(() => readQuery(key) as Items | undefined, [key]);
  const latest = useRef<{ key: string; results: Items }>(undefined);
  if (loaded) {
    latest.current = { key, results: live.results };
  }
  const results = live.results;
  const toSave = useMemo(
    () => (loaded ? (results.slice(0, MAX_SAVED_ENTRIES) as Value) : undefined),
    [loaded, results],
  );
  useSaved(key, toSave);
  const shown = latest.current?.key === key ? latest.current.results : saved;
  return loaded || shown === undefined
    ? { results: live.results, status: live.status, loadMore: live.loadMore }
    : {
        results: shown,
        status: "Exhausted" as const,
        loadMore: live.loadMore,
      };
}

/**
 * Reads a group again after sending changes to it, so that what is saved on
 * the device includes them even when no page shows the group. Only what was
 * saved before, and what no page on screen saves already.
 */
export async function refreshSavedGroup(
  convex: ConvexReactClient,
  groupId: Id<"groups">,
) {
  const refresh = async (
    query: Query,
    args: Record<string, Value>,
    load: () => Promise<Value>,
  ) => {
    const key = queryKey(getFunctionName(query), args);
    if (keptUpToDate.get(key) || readQuery(key) === undefined) {
      return;
    }
    writeQuery(key, await load());
  };
  const entries = async (kind?: "settlement") =>
    (
      await convex.query(api.expenses.list, {
        groupId,
        ...(kind && { kind }),
        paginationOpts: { numItems: MAX_SAVED_ENTRIES, cursor: null },
      })
    ).page;
  const { items, lists, stores, expenses } = api;
  // The main list, and the secondary ones known on the device.
  const saved = readQuery(
    queryKey(getFunctionName(lists.list), { groupId }),
  ) as FunctionReturnType<typeof lists.list> | undefined;
  const refs = [
    { groupId },
    ...(saved ?? []).map((list) => ({ groupId, listId: list._id })),
  ];
  await Promise.all([
    ...refs.flatMap((list) => [
      refresh(items.list, list, () => convex.query(items.list, list)),
      refresh(items.memory, list, () => convex.query(items.memory, list)),
      refresh(stores.list, list, () => convex.query(stores.list, list)),
    ]),
    refresh(stores.listAll, { groupId }, () =>
      convex.query(stores.listAll, { groupId }),
    ),
    refresh(expenses.overview, { groupId }, () =>
      convex.query(expenses.overview, { groupId }),
    ),
    refresh(expenses.list, { groupId }, () => entries()),
    refresh(expenses.list, { groupId, kind: "settlement" }, () =>
      entries("settlement"),
    ),
  ]).catch(() => {
    // The next page to show the group saves it again.
  });
}
