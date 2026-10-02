import { convexBetterAuthReactStart } from "@convex-dev/better-auth/react-start";
import { env } from "#/lib/env";

export const {
  handler,
  getToken,
  fetchAuthQuery,
  fetchAuthMutation,
  fetchAuthAction,
} = convexBetterAuthReactStart({
  convexUrl: env.convexUrl,
  convexSiteUrl: env.convexSiteUrl,
});
