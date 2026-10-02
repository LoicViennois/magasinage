import { useEffect, useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { api } from "#convex/_generated/api";
import { SIGNUP_INVITE_COOKIE } from "#convex/lib/tokens";
import { FormMessage } from "#/components/app/form-message";
import { RoutePending } from "#/components/app/route-status";
import { AlternativeSignIn } from "#/features/auth/alternative-sign-in";
import { AuthLayout } from "#/features/auth/auth-layout";
import { needsAdmin } from "#/features/auth/setup-status";
import { SignUpForm } from "#/features/auth/sign-up-form";
import { m } from "#/i18n";

export const Route = createFileRoute("/signup/$token")({
  beforeLoad: async ({ context }) => {
    if (await needsAdmin(context.queryClient)) {
      throw redirect({ to: "/setup" });
    }
  },
  head: () => ({ meta: [{ title: m.signupInvite.title }] }),
  component: SignupPage,
});

/**
 * The sign-up gate runs inside Better Auth, so the token travels in a
 * short-lived cookie: it then also works for Google and magic links.
 */
function setSignupInviteCookie(token: string | null) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = token
    ? `${SIGNUP_INVITE_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=86400; SameSite=Lax${secure}`
    : `${SIGNUP_INVITE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}

function SignupPage() {
  const { token } = Route.useParams();
  // Captured once: queries must not read the clock themselves.
  const [now] = useState(() => Date.now());
  const preview = useQuery(api.signupInvitations.preview, { token, now });

  useEffect(() => {
    if (preview?.valid) {
      setSignupInviteCookie(token);
    }
  }, [preview?.valid, token]);

  if (preview === undefined) {
    return (
      <AuthLayout title={m.signupInvite.title}>
        <RoutePending />
      </AuthLayout>
    );
  }

  if (!preview.valid) {
    return (
      <AuthLayout title={m.signupInvite.title}>
        <FormMessage
          message={{ tone: "error", text: m.signupInvite.invalid }}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={m.signupInvite.title}
      description={m.signupInvite.description}
    >
      <div className="flex flex-col gap-6">
        <SignUpForm redirectTo="/" />
        <AlternativeSignIn redirectTo="/" />
      </div>
    </AuthLayout>
  );
}
