/// <reference types="vite/client" />
import { useEffect } from "react";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouteContext,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";
import type { ConvexQueryClient } from "@convex-dev/react-query";
import type { QueryClient } from "@tanstack/react-query";
import TanStackQueryDevtools from "../integrations/tanstack-query/devtools";
import appCss from "../styles.css?url";
import { appConfig } from "#/config";
import { umamiTracker } from "#/features/analytics/umami";
import { primeAuthToken } from "#/lib/auth-token";
import { ResilientConvexAuthProvider } from "#/features/auth/convex-auth-provider";
import { getAuth, getClientAuth } from "#/features/auth/session";
import { ReachabilityProvider } from "#/features/offline/queries";
import { setSessionHint } from "#/features/offline/storage";
import { Toaster } from "#/components/ui/toast";
import { ProduceField } from "#/components/app/produce-field";
import { themeScript } from "#/features/theme/theme";

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  convexQueryClient: ConvexQueryClient;
}>()({
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        // The keyboard shrinks the page, so bottom sheets stay above it.
        content:
          "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content",
      },
      {
        title: appConfig.longName,
      },
      {
        name: "description",
        content: appConfig.description,
      },
      { name: "theme-color", content: appConfig.themeColor },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: appConfig.shortName },
      // Invite and reset tokens are in URLs: other sites get the origin only,
      // also in browsers whose default policy says more.
      { name: "referrer", content: "strict-origin-when-cross-origin" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon-32.png", sizes: "32x32" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  beforeLoad: async (ctx) => {
    if (typeof window !== "undefined") {
      return { ...(await getClientAuth()), shell: false, rendered: false };
    }
    const { token, shell } = await getAuth();

    // all queries, mutations and actions through TanStack Query will be
    // authenticated during SSR if we have a valid token
    if (token) {
      // During SSR only (the only time serverHttpClient exists),
      // set the auth token to make HTTP queries with.
      ctx.context.convexQueryClient.serverHttpClient?.setAuth(token);
    }

    return {
      isAuthenticated: !!token,
      token,
      shell,
      offline: false,
      rendered: true,
    };
  },
  component: RootComponent,
  shellComponent: RootDocument,
});

function RootComponent() {
  const context = useRouteContext({ from: Route.id });
  // Only a token the server read from the cookies is known. The app shell
  // knows nobody, and in the browser `token: null` can mean "not known yet"
  // (session.ts): priming with it would read as signed out on the next page.
  if (context.rendered && !context.shell) {
    primeAuthToken(context.token);
  }
  useEffect(() => {
    if (context.token) {
      setSessionHint();
    }
  }, [context.token]);
  useEffect(() => {
    // Lets end-to-end tests wait until React handles input events.
    document.documentElement.dataset.hydrated = "true";
    // Only production builds have a service worker (see vite.config.ts).
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      void import("#/features/pwa/register").then((pwa) =>
        pwa.registerServiceWorker(),
      );
    }
  }, []);

  return (
    <ResilientConvexAuthProvider
      client={context.convexQueryClient.convexClient}
      initialToken={context.token}
    >
      <ProduceField />
      <Toaster>
        <ReachabilityProvider>
          <Outlet />
        </ReachabilityProvider>
      </Toaster>
      <TanStackDevtools
        config={{
          // Clear of the round add button, bottom right on phones.
          position: "bottom-left",
          // Keep the dev-only overlay from obscuring bottom-sheet buttons in Playwright.
          hideInAutomation: true,
        }}
        plugins={[
          {
            name: "Tanstack Router",
            render: <TanStackRouterDevtoolsPanel />,
          },
          TanStackQueryDevtools,
        ]}
      />
    </ResilientConvexAuthProvider>
  );
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    // The theme script sets the `dark` class before React hydrates.
    <html lang={appConfig.locale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <HeadContent />
        {/* Not in `head().scripts`: TanStack Router removes those after
            hydration and can add them again, running the tracker twice. */}
        {__UMAMI_INLINE_SCRIPT__ && (
          <>
            <script
              dangerouslySetInnerHTML={{ __html: __UMAMI_INLINE_SCRIPT__ }}
            />
            <script {...umamiTracker} />
          </>
        )}
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
