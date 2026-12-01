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
import { createServerFn } from "@tanstack/react-start";
import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import type { ConvexQueryClient } from "@convex-dev/react-query";
import type { QueryClient } from "@tanstack/react-query";
import TanStackQueryDevtools from "../integrations/tanstack-query/devtools";
import appCss from "../styles.css?url";
import { providerAuthClient } from "../lib/auth-client";
import { getToken } from "../lib/auth-server";
import { appConfig } from "#/config";
import { getCachedAuthToken, primeAuthToken } from "#/lib/auth-token";
import { Toaster } from "#/components/ui/toast";
import { themeScript } from "#/features/theme/theme";

// Get auth information for SSR using available cookies
const getAuth = createServerFn({ method: "GET" }).handler(async () => {
  return await getToken();
});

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
    const token = await getCachedAuthToken(() => getAuth());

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
    };
  },
  component: RootComponent,
  shellComponent: RootDocument,
});

function RootComponent() {
  const context = useRouteContext({ from: Route.id });
  primeAuthToken(context.token);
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
    <ConvexBetterAuthProvider
      client={context.convexQueryClient.convexClient}
      authClient={providerAuthClient}
      initialToken={context.token}
    >
      <Toaster>
        <Outlet />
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
    </ConvexBetterAuthProvider>
  );
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    // The theme script sets the `dark` class before React hydrates.
    <html lang={appConfig.locale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
