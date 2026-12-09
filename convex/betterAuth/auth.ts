import { createClient } from "@convex-dev/better-auth";
import type { AuthFunctions } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import type { GenericCtx } from "@convex-dev/better-auth/utils";
import type { BetterAuthOptions } from "better-auth";
import { betterAuth } from "better-auth";
import { APIError, getSessionFromCtx } from "better-auth/api";
import { anonymous } from "better-auth/plugins/anonymous";
import { magicLink } from "better-auth/plugins/magic-link";
import { components, internal } from "../_generated/api";
import { env } from "../_generated/server";
import type { DataModel } from "../_generated/dataModel";
import authConfig from "../auth.config";
import { leaveAllGroups } from "../groups";
import { getResendConfig, sendEmail } from "../lib/email";
import { LINK_LIFETIME_SECONDS, authEmails } from "../lib/emailTemplates";
import { createProfile } from "../lib/profiles";
import { readCookie, SIGNUP_INVITE_COOKIE } from "../lib/tokens";
import schema from "./schema";

// Trigger handlers are exported from convex/auth.ts; the explicit type
// breaks the circular reference through the generated `internal` object.
const authFunctions: AuthFunctions = internal.auth;

// Better Auth Component
export const authComponent = createClient<DataModel, typeof schema>(
  components.betterAuth,
  {
    local: { schema },
    verbose: false,
    authFunctions,
    // Mirror Better Auth users into the app `users` table in the same
    // transaction, so app tables can reference `Id<"users">`.
    triggers: {
      user: {
        onCreate: async (ctx, authUser) => {
          await createProfile(ctx, {
            authId: authUser._id,
            name: authUser.name,
            email: authUser.email,
            image: authUser.image ?? undefined,
            isAnonymous: authUser.isAnonymous === true,
          });
        },
        onUpdate: async (ctx, authUser) => {
          const user = await ctx.db
            .query("users")
            .withIndex("by_authId", (q) => q.eq("authId", authUser._id))
            .unique();
          if (user) {
            await ctx.db.patch("users", user._id, {
              name: authUser.name,
              email: authUser.email,
              image: authUser.image ?? undefined,
            });
          }
        },
        onDelete: async (ctx, authUser) => {
          const user = await ctx.db
            .query("users")
            .withIndex("by_authId", (q) => q.eq("authId", authUser._id))
            .unique();
          if (!user) {
            return;
          }
          await leaveAllGroups(ctx, user._id);
          await ctx.db.delete("users", user._id);
        },
      },
    },
  },
);

// Better Auth Options
const LOCAL_ORIGINS = ["http://localhost:*", "http://127.0.0.1:*"];

/** Whether the app runs on this machine (development, end-to-end tests). */
function isLocalSite(siteUrl: string | undefined) {
  if (!siteUrl) {
    return false;
  }
  try {
    const { hostname } = new URL(siteUrl);
    return hostname === "localhost" || hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

export const createAuthOptions = (ctx: GenericCtx<DataModel>) => {
  const email = getResendConfig(
    env.AUTH_RESEND_KEY,
    env.AUTH_RESEND_FROM,
    env.AUTH_RESEND_URL,
  );
  const site = { appName: "Magasinage", siteUrl: env.SITE_URL };

  return {
    appName: site.appName,
    baseURL: env.SITE_URL,
    // A local deployment serves the app on several ports: the dev server,
    // and the production build of the end-to-end tests (e2e/pwa.spec.ts).
    trustedOrigins: isLocalSite(env.SITE_URL) ? LOCAL_ORIGINS : [],
    secret: env.BETTER_AUTH_SECRET,
    database: authComponent.adapter(ctx),
    // Guest sessions cannot be recovered once expired, so sessions last 30
    // days of inactivity instead of 7 (refreshed daily while in use).
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    // Convex functions are stateless, so counters must live in the database.
    // Sensitive endpoints get stricter limits than Better Auth's defaults.
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
        "/sign-in/magic-link": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
        "/send-verification-email": { window: 60, max: 3 },
        "/sign-in/anonymous": { window: 60, max: 5 },
      },
    },
    databaseHooks: {
      user: {
        create: {
          // Who may create an account (magic links never create one, see
          // below): the very first user, who becomes admin, people
          // with a sign-up link from the admin (cookie set by
          // /signup/$token), and guests who joined a group through an
          // invite link. Guest sessions themselves are always allowed; they
          // can only join by invite.
          before: async (user, endpoint) => {
            if (user.isAnonymous === true || !("runQuery" in ctx)) {
              return;
            }
            const session = endpoint
              ? await getSessionFromCtx(endpoint, { disableRefresh: true })
              : null;
            const allowed = await ctx.runQuery(
              internal.users.canCreateAccount,
              {
                email: user.email,
                guestAuthId: session?.user.isAnonymous
                  ? session.user.id
                  : undefined,
                signupToken: readCookie(
                  endpoint?.headers?.get("cookie"),
                  SIGNUP_INVITE_COOKIE,
                ),
                now: Date.now(),
              },
            );
            if (!allowed) {
              throw new APIError("FORBIDDEN", {
                code: "SIGN_UP_NOT_ALLOWED",
                message: "Accounts can only be created from an invitation.",
              });
            }
          },
          // Sign-up links are single use.
          after: async (user, endpoint) => {
            const token = readCookie(
              endpoint?.headers?.get("cookie"),
              SIGNUP_INVITE_COOKIE,
            );
            if (token && user.isAnonymous !== true && "runMutation" in ctx) {
              await ctx.runMutation(internal.signupInvitations.consume, {
                token,
                authId: user.id,
              });
            }
          },
        },
        update: {
          before: async (user) => {
            if (typeof user.name === "string") {
              const name = user.name.trim();
              if (name.length < 1 || name.length > 80) {
                throw new APIError("BAD_REQUEST", {
                  code: "INVALID_NAME",
                  message: "Name must be between 1 and 80 characters.",
                });
              }
              return { data: { ...user, name } };
            }
          },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      // Verification and resets need email; without Resend, accounts work
      // unverified, which is only acceptable for local development.
      requireEmailVerification: email !== null,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: LINK_LIFETIME_SECONDS.resetPassword,
      sendResetPassword: email
        ? async ({ user, url }) => {
            await sendEmail(email, {
              to: user.email,
              ...authEmails.resetPassword({ url, ...site }),
            });
          }
        : undefined,
    },
    emailVerification: email
      ? {
          sendOnSignUp: true,
          sendOnSignIn: true,
          autoSignInAfterVerification: true,
          expiresIn: LINK_LIFETIME_SECONDS.verifyEmail,
          sendVerificationEmail: async ({ user, url }) => {
            await sendEmail(email, {
              to: user.email,
              ...authEmails.verifyEmail({ url, ...site }),
            });
          },
        }
      : undefined,
    plugins: [
      // 1-hour JWT lifetime (vs 15 min default) reduces refresh churn on
      // mobile connections while keeping tokens short-lived relative to the
      // 30-day session.
      convex({ authConfig, jwt: { expirationSeconds: 60 * 60 } }),
      // Guests: invite links create an anonymous session tied to the
      // browser. When the guest signs up or signs in, their groups move to
      // the account. The emptied anonymous user is kept: deleting it would
      // break queries still running with its token until the client
      // switches to the new session.
      anonymous({
        disableDeleteAnonymousUser: true,
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          if ("runMutation" in ctx) {
            await ctx.runMutation(internal.users.mergeGuest, {
              guestAuthId: anonymousUser.user.id,
              accountAuthId: newUser.user.id,
            });
          }
        },
      }),
      ...(email
        ? [
            magicLink({
              // Sign-in only: accounts are created from the sign-up forms.
              disableSignUp: true,
              expiresIn: LINK_LIFETIME_SECONDS.magicLink,
              // Send the link only to an existing account, but answer the
              // same either way so the form does not reveal which addresses
              // have an account.
              sendMagicLink: async ({ email: to, url }, endpoint) => {
                const existing =
                  await endpoint?.context.internalAdapter.findUserByEmail(to);
                if (!existing) {
                  return;
                }
                await sendEmail(email, {
                  to,
                  ...authEmails.magicLink({ url, ...site }),
                });
              },
            }),
          ]
        : []),
    ],
  } satisfies BetterAuthOptions;
};

// For `auth` CLI
export const options = createAuthOptions({} as GenericCtx<DataModel>);

// Better Auth Instance
export const createAuth = (ctx: GenericCtx<DataModel>) => {
  return betterAuth(createAuthOptions(ctx));
};
