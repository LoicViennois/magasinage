/**
 * Queries of the signed-in pages. Those pages render before Convex has
 * confirmed the session, and even without network (spec UI-007), so their
 * queries wait for the session instead of running signed out and failing.
 *
 * - useSessionQuery: live data once the session is confirmed.
 * - useCachedQuery: the same, and until then the last result saved on the
 *   device, for what a page shows first (groups, the list).
 */
import { useEffect, useMemo, useRef } from "react";
import { useConvexAuth, usePaginatedQuery, useQuery } from "convex/react";
import type { OptionalRestArgsOrSkip } from "convex/react";
import { getFunctionName } from "convex/server";
import type { FunctionReference, FunctionReturnType } from "convex/server";
import type { Value } from "convex/values";
import { queryKey, readQuery, writeQuery } from "./storage";

type Query = FunctionReference<"query">;

/**
 * Whether the server has confirmed the session: data is live and the
 * signed-in person can change it. False while the app shows saved data.
 */
export function useIsLive() {
  return useConvexAuth().isAuthenticated;
}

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
  return useQuery(query, ...argsOrSkip(useIsLive(), args));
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
) => usePaginatedQuery(query, useIsLive() ? args : "skip", options);
