import { useEffect, useRef } from "react";
import {
  createFileRoute,
  Outlet,
  redirect,
  useNavigate,
  useHydrated,
  useRouterState,
} from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { cn } from "cn";
import { AboutDialog } from "#/components/app/about-dialog";
import { AwningHeader } from "#/components/app/awning-header";
import {
  AwningTitleProvider,
  useAwningTitle,
} from "#/components/app/awning-title";
import { RoutePending } from "#/components/app/route-status";
import { UserMenu } from "#/features/auth/user-menu";
import { ThemeMenu } from "#/features/theme/theme-menu";
import { getClientAuth } from "#/features/auth/session";
import { useReconnectOnReturn } from "#/features/offline/queries";
import {
  getNetworkConnection,
  watchRecovery,
} from "#/features/offline/recovery";
import { OfflineBanner } from "#/features/offline/offline-banner";
import { RefusedChanges } from "#/features/offline/refused-changes";
import { useSendChanges } from "#/features/offline/use-outbox";
import {
  OfflineAwareError,
  OfflineError,
} from "#/features/offline/offline-error";
import {
  clearOfflineData,
  hasSessionHint,
  setSessionHint,
} from "#/features/offline/storage";
import { m } from "#/i18n";
import { authClient } from "#/lib/auth-client";
import { clearAuthTokenCache } from "#/lib/auth-token";

/**
 * Layout for every signed-in page. Routes under src/routes/_authed/ are
 * protected by this guard; data is still protected server-side by
 * authedQuery/authedMutation.
 */
export const Route = createFileRoute("/_authed")({
  beforeLoad: async ({ context, location }) => {
    // The app shell, served by the service worker, was rendered for no one.
    const auth = context.shell ? await getClientAuth() : context;
    if (auth.offline) {
      throw new OfflineError();
    }
    if (!auth.isAuthenticated) {
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }
  },
  component: AuthedLayout,
  errorComponent: OfflineAwareError,
});

function AuthedLayout() {
  useRedirectWhenSignedOut();
  useReconnectOnReturn();
  useSendChanges();
  return (
    <AwningTitleProvider>
      <AuthedShell />
    </AwningTitleProvider>
  );
}

function AuthedShell() {
  const { isAuthenticated } = useConvexAuth();
  // Before the server confirms the session (or without network), pages show
  // what was saved on the device. Read once hydrated: the server knows nothing
  // of it.
  const hydrated = useHydrated();
  const showPages = isAuthenticated || (hydrated && hasSessionHint());
  // A page titled on the awning starts right under it, to leave room for
  // its content (a group's list).
  const titled = useAwningTitle() !== null;

  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-citron focus:font-semibold focus:text-citron-foreground focus:px-3 focus:py-2 focus:shadow"
      >
        {m.shell.skipToContent}
      </a>
      <AwningHeader>
        <AboutDialog />
        <ThemeMenu />
        {showPages && <UserMenu />}
      </AwningHeader>
      <main
        id="main"
        className={cn(
          "mx-auto w-full max-w-3xl flex-1 px-4 pb-16",
          titled ? "pt-7" : "pt-12 sm:pt-14",
        )}
      >
        {/* Private queries start only once Convex has the session token
            (features/offline/queries.ts). */}
        {showPages && <OfflineBanner />}
        {showPages && <RefusedChanges />}
        {showPages ? <Outlet /> : <RoutePending />}
      </main>
    </div>
  );
}

/**
 * Sends the user to the login page if the session ends while the page is
 * open (expiry, sign-out in another tab), once the server says so: without
 * network, the session stays as known on this device. Remembers the session
 * on the device once Convex confirms it.
 *
 * Uses the page currently shown, not the one being loaded: while the
 * navigation to /login is pending this layout is still mounted, and reading
 * the pending location would nest /login in its own `redirect` param forever.
 */
function useRedirectWhenSignedOut() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const session = authClient.useSession();
  const signedOut =
    !session.isPending &&
    !session.data &&
    (!session.error || session.error.status === 401);
  const navigate = useNavigate();
  const href = useRouterState({ select: (s) => s.resolvedLocation?.href });
  const isNavigating = useRouterState({
    select: (s) => s.location.href !== s.resolvedLocation?.href,
  });
  // Convex dropping a session it had (expired, account deleted): ask Better
  // Auth again, so that `signedOut` reflects the server, not its last answer.
  const wasAuthenticated = useRef(false);
  const refetchSession = session.refetch;
  const isPendingRef = useRef(session.isPending);
  isPendingRef.current = session.isPending;

  // If the initial get-session request fails on a transient network error
  // (while navigator.onLine stays true on a flaky link), Better Auth does not
  // retry on its own. Keep retrying with capped backoff and on resume signals
  // until the session loads or the server confirms sign-out.
  const sessionFailedOnce = useRef(false);
  if (session.data || signedOut) {
    sessionFailedOnce.current = false;
  } else if (
    !session.isPending &&
    session.error &&
    session.error.status !== 401
  ) {
    sessionFailedOnce.current = true;
  }
  const needsSessionRecovery =
    sessionFailedOnce.current &&
    !session.data &&
    !signedOut &&
    hasSessionHint();

  useEffect(() => {
    if (!needsSessionRecovery) {
      return;
    }
    return watchRecovery({
      doc: document,
      win: window,
      connection: getNetworkConnection(),
      isOnline: () => navigator.onLine,
      recover: () => {
        if (!isPendingRef.current) {
          void refetchSession();
        }
      },
    });
  }, [needsSessionRecovery, refetchSession]);

  useEffect(() => {
    if (isAuthenticated) {
      wasAuthenticated.current = true;
      setSessionHint();
    } else if (wasAuthenticated.current && !isLoading) {
      wasAuthenticated.current = false;
      void refetchSession();
    }
  }, [isAuthenticated, isLoading, refetchSession]);
  useEffect(() => {
    if (!isLoading && !isAuthenticated && signedOut && !isNavigating) {
      clearOfflineData();
      clearAuthTokenCache();
      void navigate({
        to: "/login",
        search: { redirect: href },
        replace: true,
      });
    }
  }, [isAuthenticated, isLoading, signedOut, isNavigating, navigate, href]);
}
