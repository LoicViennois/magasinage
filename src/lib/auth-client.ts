import { convexClient } from "@convex-dev/better-auth/client/plugins";
import type { AuthClient } from "@convex-dev/better-auth/react";
import { anonymousClient, magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  // Better Auth reloads the page on `callbackURL` after a sign-in, racing the
  // router navigation in useAfterSignIn. The app navigates itself instead;
  // callbackURL still sets where the e-mailed links lead.
  disableDefaultFetchPlugins: true,
  plugins: [convexClient(), magicLinkClient(), anonymousClient()],
});

// @convex-dev/better-auth 0.12 declares the provider prop with
// `useSession().data: never`, which rejects every typed client. Keep the
// widening here so the rest of the app uses the fully typed `authClient`.
export const providerAuthClient = authClient as unknown as AuthClient;
