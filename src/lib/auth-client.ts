import { convexClient } from "@convex-dev/better-auth/client/plugins";
import { anonymousClient, magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  // Better Auth reloads the page on `callbackURL` after a sign-in, racing the
  // router navigation in useAfterSignIn. The app navigates itself instead;
  // callbackURL still sets where the e-mailed links lead.
  disableDefaultFetchPlugins: true,
  plugins: [convexClient(), magicLinkClient(), anonymousClient()],
});
