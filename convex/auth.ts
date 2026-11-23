import { v } from "convex/values";
import { env, query } from "./_generated/server";
import { authComponent } from "./betterAuth/auth";

// Internal mutations the Better Auth component calls to run the triggers
// declared in betterAuth/auth.ts.
export const { onCreate, onUpdate, onDelete } = authComponent.triggersApi();

export const getSignInMethods = query({
  args: {},
  // `email` enables magic links, email verification and password resets.
  returns: v.object({ email: v.boolean() }),
  handler: async () => {
    // This boolean contains no credentials and only controls the sign-in UI.
    const email = !!(env.AUTH_RESEND_KEY && env.AUTH_RESEND_FROM);
    return { email };
  },
});
