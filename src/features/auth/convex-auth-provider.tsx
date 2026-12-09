import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { ConvexProviderWithAuth, useConvexAuth } from "convex/react";
import type { ConvexReactClient } from "convex/react";
import {
  TOKEN_RETRY_DELAYS_MS,
  fetchTokenWithRetry,
  getNetworkConnection,
  watchRecovery,
} from "#/features/offline/recovery";
import type { TokenAttemptResult } from "#/features/offline/recovery";
import { authClient } from "#/lib/auth-client";

let initialTokenUsed = false;

/** Convex JWTs minted by Better Auth carry the Better Auth session id. */
function getTokenSessionId(token: string): string | undefined {
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const parsed: unknown = JSON.parse(json);
    if (
      parsed &&
      typeof parsed === "object" &&
      "sessionId" in parsed &&
      typeof parsed.sessionId === "string"
    ) {
      return parsed.sessionId;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

async function requestConvexToken(): Promise<TokenAttemptResult> {
  try {
    const { data, error } = await authClient.convex.token({
      fetchOptions: { throw: false },
    });
    if (data?.token) {
      return { kind: "token", token: data.token };
    }
    const status = error?.status;
    if (status === 401 || status === 403) {
      return { kind: "unauthorized" };
    }
    return { kind: "transient" };
  } catch {
    return { kind: "transient" };
  }
}

/**
 * Provides a Convex client authenticated with Better Auth, with two layers of
 * resilience against transient mobile network drops (spec UI-007):
 *
 * 1. Transient failures in `fetchAccessToken` are retried with backoff before
 *    returning `null`, preventing Convex's AuthenticationManager from entering
 *    its permanent `noAuth` state on a brief blip or radio wake-up.
 * 2. If an extended outage still pushes Convex into `noAuth` while the Better
 *    Auth session is still valid, `AuthRecoveryWatcher` automatically
 *    re-triggers `setAuth()` on capped backoff and on resume signals
 *    (foregrounding, `pageshow`, `online`, Wi-Fi/cellular switches).
 */
export function ResilientConvexAuthProvider({
  children,
  client,
  initialToken,
}: {
  children: ReactNode;
  client: ConvexReactClient;
  initialToken?: string | null;
}) {
  const [retryGeneration, setRetryGeneration] = useState(0);
  const retryGenerationRef = useRef(retryGeneration);
  retryGenerationRef.current = retryGeneration;
  const unauthorizedRef = useRef(false);

  const retryAuth = useCallback(() => {
    setRetryGeneration((n) => n + 1);
  }, []);

  const useAuth = useUseResilientBetterAuth(
    initialToken,
    retryGenerationRef,
    unauthorizedRef,
  );

  return (
    <ConvexProviderWithAuth client={client} useAuth={useAuth}>
      <AuthRecoveryWatcher
        unauthorizedRef={unauthorizedRef}
        onRetry={retryAuth}
      />
      {children}
    </ConvexProviderWithAuth>
  );
}

function useUseResilientBetterAuth(
  initialToken: string | null | undefined,
  retryGenerationRef: RefObject<number>,
  unauthorizedRef: RefObject<boolean>,
) {
  useEffect(() => {
    if (!initialTokenUsed) {
      initialTokenUsed = true;
    }
  }, []);

  return useMemo(
    () =>
      function useAuthFromBetterAuth() {
        const {
          data: session,
          error: sessionError,
          isPending: isSessionPending,
          refetch: refetchSession,
        } = authClient.useSession();

        // The SSR token stands in for the session until it first loads.
        const [ssrToken, setSsrToken] = useState(() => {
          const token = initialTokenUsed ? null : initialToken;
          return token ? { sessionId: getTokenSessionId(token), token } : null;
        });

        // Keep the SSR token while get-session is retrying a transient network
        // failure; drop it as soon as Better Auth returns a real session or
        // confirms the user is signed out.
        const hasTransientSessionError =
          !isSessionPending &&
          !session &&
          Boolean(sessionError) &&
          sessionError?.status !== 401;
        useEffect(() => {
          if (!isSessionPending && ssrToken && !hasTransientSessionError) {
            setSsrToken(null);
          }
        }, [isSessionPending, ssrToken, hasTransientSessionError]);

        const isSsrTokenActive =
          (isSessionPending || hasTransientSessionError) && ssrToken !== null;
        const isAuthenticated = Boolean(session?.session) || isSsrTokenActive;
        const sessionId = isSsrTokenActive
          ? ssrToken.sessionId
          : session?.session.id;
        const generation = retryGenerationRef.current;

        const cachedTokenRef = useRef<{
          sessionId: string | undefined;
          generation: number;
          token: string;
        } | null>(
          ssrToken
            ? {
                sessionId: ssrToken.sessionId,
                generation: 0,
                token: ssrToken.token,
              }
            : null,
        );
        const pendingTokenRef = useRef<{
          sessionId: string | undefined;
          generation: number;
          promise: Promise<string | null>;
        } | null>(null);
        const sessionAbortRef = useRef<AbortController | null>(null);
        const refetchSessionRef = useRef(refetchSession);
        refetchSessionRef.current = refetchSession;

        useEffect(() => {
          unauthorizedRef.current = false;
          const controller = new AbortController();
          sessionAbortRef.current = controller;
          return () => {
            controller.abort();
          };
        }, [sessionId]);

        const fetchAccessToken = useCallback(
          async ({
            forceRefreshToken = false,
          }: { forceRefreshToken?: boolean } = {}) => {
            if (!forceRefreshToken) {
              const pending = pendingTokenRef.current;
              if (
                pending &&
                pending.sessionId === sessionId &&
                pending.generation === generation
              ) {
                return pending.promise;
              }
              const cached = cachedTokenRef.current;
              if (
                cached &&
                cached.sessionId === sessionId &&
                cached.generation === generation
              ) {
                return cached.token;
              }
            }

            // Live operations retry transient errors over the grace window so
            // short blips never drop Convex auth. Recovery cycles already have
            // their own backoff loop, so each cycle makes a single probe.
            const delays = generation === 0 ? TOKEN_RETRY_DELAYS_MS : [];
            const promise = fetchTokenWithRetry(requestConvexToken, {
              delays,
              isOnline: () =>
                typeof navigator === "undefined" ? true : navigator.onLine,
              signal: sessionAbortRef.current?.signal,
            }).then((result) => {
              if (pendingTokenRef.current?.promise === promise) {
                pendingTokenRef.current = null;
              }
              if (result.kind === "token") {
                unauthorizedRef.current = false;
                cachedTokenRef.current = {
                  sessionId,
                  generation,
                  token: result.token,
                };
                return result.token;
              }
              if (
                cachedTokenRef.current &&
                cachedTokenRef.current.sessionId === sessionId
              ) {
                cachedTokenRef.current = null;
              }
              if (result.kind === "unauthorized") {
                unauthorizedRef.current = true;
                void refetchSessionRef.current();
              }
              return null;
            });

            pendingTokenRef.current = { sessionId, generation, promise };
            return promise;
          },
          // Re-create only when the session changes or recovery explicitly
          // asks Convex to call setAuth() again.
          [sessionId, generation],
        );

        return useMemo(
          () => ({
            isLoading: isSessionPending && !isAuthenticated,
            isAuthenticated,
            fetchAccessToken,
          }),
          [isSessionPending, isAuthenticated, fetchAccessToken],
        );
      },
    // initialToken is only read on first mount; refs stay stable.
    [],
  );
}

/**
 * Watches for Convex dropping into `noAuth` while Better Auth still reports an
 * active session, and asks `ResilientConvexAuthProvider` to re-run `setAuth()`
 * with capped exponential backoff and immediate retries on resume signals.
 */
function AuthRecoveryWatcher({
  unauthorizedRef,
  onRetry,
}: {
  unauthorizedRef: RefObject<boolean>;
  onRetry: () => void;
}) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { data: session } = authClient.useSession();
  const hasBetterAuthSession = Boolean(session?.session);

  const isLoadingRef = useRef(isLoading);
  isLoadingRef.current = isLoading;

  // Keep the recovery watcher mounted across `isLoading` cycles once auth has
  // failed, so exponential backoff advances smoothly until auth succeeds.
  const authFailedOnce = useRef(false);
  if (isAuthenticated || !hasBetterAuthSession) {
    authFailedOnce.current = false;
  } else if (!isLoading) {
    authFailedOnce.current = true;
  }

  const needsRecovery =
    hasBetterAuthSession &&
    !isAuthenticated &&
    (!isLoading || authFailedOnce.current);

  useEffect(() => {
    if (!needsRecovery) {
      return;
    }
    return watchRecovery({
      doc: document,
      win: window,
      connection: getNetworkConnection(),
      isOnline: () => navigator.onLine,
      recover: () => {
        if (!isLoadingRef.current && !unauthorizedRef.current) {
          onRetry();
        }
      },
    });
  }, [needsRecovery, unauthorizedRef, onRetry]);

  return null;
}
