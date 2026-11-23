import { useEffect } from "react";
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { RoutePending } from "#/components/app/route-status";
import { UserMenu } from "#/features/auth/user-menu";
import { ThemeMenu } from "#/features/theme/theme-menu";
import { appConfig } from "#/config";
import { m } from "#/i18n";

/**
 * Layout for every signed-in page. Routes under src/routes/_authed/ are
 * protected by this guard; data is still protected server-side by
 * authedQuery/authedMutation.
 */
export const Route = createFileRoute("/_authed")({
  beforeLoad: ({ context, location }) => {
    if (!context.isAuthenticated) {
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const { isAuthenticated } = useConvexAuth();
  useRedirectWhenSignedOut();

  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow"
      >
        {m.shell.skipToContent}
      </a>
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 px-4">
          <Link
            to="/"
            className="flex items-center gap-2 font-semibold tracking-tight"
          >
            <img src="/icon.svg" alt="" className="size-6 rounded-md" />
            {appConfig.name}
          </Link>
          <div className="flex items-center gap-1">
            <ThemeMenu />
            {isAuthenticated && <UserMenu />}
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        {/* Private queries start only once Convex has the session token. */}
        {isAuthenticated ? <Outlet /> : <RoutePending />}
      </main>
    </div>
  );
}

/**
 * Sends the user to the login page if the session ends while the page is
 * open (expiry, sign-out in another tab).
 *
 * Uses the page currently shown, not the one being loaded: while the
 * navigation to /login is pending this layout is still mounted, and reading
 * the pending location would nest /login in its own `redirect` param forever.
 */
function useRedirectWhenSignedOut() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const navigate = useNavigate();
  const href = useRouterState({ select: (s) => s.resolvedLocation?.href });
  const isNavigating = useRouterState({
    select: (s) => s.location.href !== s.resolvedLocation?.href,
  });
  useEffect(() => {
    if (!isLoading && !isAuthenticated && !isNavigating) {
      void navigate({
        to: "/login",
        search: { redirect: href },
        replace: true,
      });
    }
  }, [isAuthenticated, isLoading, isNavigating, navigate, href]);
}
