import { useEffect } from "react";
import {
  createFileRoute,
  Outlet,
  redirect,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { cn } from "cn";
import { AwningHeader } from "#/components/app/awning-header";
import {
  AwningTitleProvider,
  useAwningTitle,
} from "#/components/app/awning-title";
import { RoutePending } from "#/components/app/route-status";
import { UserMenu } from "#/features/auth/user-menu";
import { ThemeMenu } from "#/features/theme/theme-menu";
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
  useRedirectWhenSignedOut();
  return (
    <AwningTitleProvider>
      <AuthedShell />
    </AwningTitleProvider>
  );
}

function AuthedShell() {
  const { isAuthenticated } = useConvexAuth();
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
        <ThemeMenu />
        {isAuthenticated && <UserMenu />}
      </AwningHeader>
      <main
        id="main"
        className={cn(
          "mx-auto w-full max-w-3xl flex-1 px-4 pb-16",
          titled ? "pt-7" : "pt-12 sm:pt-14",
        )}
      >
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
