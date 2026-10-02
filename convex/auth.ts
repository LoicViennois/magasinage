import { v } from "convex/values";
import { env, query } from "./_generated/server";
import { authComponent } from "./betterAuth/auth";

// Internal mutations the Better Auth component calls to run the triggers
// declared in betterAuth/auth.ts.
export const { onCreate, onUpdate, onDelete } = authComponent.triggersApi();

export const getSignInMethods = query({
  args: {},
  // `email` enables magic links, email verification and password resets.
  returns: v.object({ google: v.boolean(), email: v.boolean() }),
  handler: async () => {
    // These booleans contain no credentials and only control the sign-in UI.
    const google = !!(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET);
    const email = !!(env.AUTH_RESEND_KEY && env.AUTH_RESEND_FROM);
    return { google, email };
  },
});
