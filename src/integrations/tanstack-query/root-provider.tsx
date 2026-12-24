import { QueryClient } from "@tanstack/react-query";
import { ConvexQueryClient } from "@convex-dev/react-query";
import { webSocketConstructor } from "#/features/offline/socket";
import { env } from "#/lib/env";

export function getContext() {
  // Public pages (login, invite) run queries without a session, so queries
  // must not wait for auth. Private pages render only once Convex is
  // authenticated (see routes/_authed.tsx).
  // Reuse the initial valid JWT instead of burning a second HTTP token fetch
  // on connect, and refresh with a 60 s leeway so transient blips have room
  // to retry before expiry.
  const convexQueryClient = new ConvexQueryClient(env.convexUrl, {
    initialAuthTokenReuse: true,
    authRefreshTokenLeewaySeconds: 60,
    // Changes wait on the device and are sent at the next launch: leaving the
    // page loses nothing (spec OFF-002).
    unsavedChangesWarning: false,
    webSocketConstructor,
  });

  const queryClient: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        queryKeyHashFn: convexQueryClient.hashFn(),
        queryFn: convexQueryClient.queryFn(),
      },
    },
  });

  convexQueryClient.connect(queryClient);

  return {
    queryClient,
    convexQueryClient,
  };
}
