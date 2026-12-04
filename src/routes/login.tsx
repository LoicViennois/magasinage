import { useEffect } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { AuthLayout } from "#/features/auth/auth-layout";
import { sanitizeRedirect } from "#/features/auth/redirect";
import { needsAdmin } from "#/features/auth/setup-status";
import { SignInForm } from "#/features/auth/sign-in-form";
import { m } from "#/i18n";
import { authClient } from "#/lib/auth-client";

type LoginSearch = { redirect?: string };

// Sign-in only: accounts are created on first launch (/setup) or by guests
// who joined from an invite link (/account).
export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    redirect:
      search.redirect === undefined
        ? undefined
        : sanitizeRedirect(search.redirect),
  }),
  beforeLoad: async ({ context, search }) => {
    if (await needsAdmin(context.queryClient)) {
      throw redirect({ to: "/setup" });
    }
    // Guests may sign in to an existing account from here.
    if (context.isAuthenticated && !search.redirect) {
      throw redirect({ to: "/" });
    }
  },
  head: () => ({ meta: [{ title: m.auth.signInTab }] }),
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const redirectTo = sanitizeRedirect(search.redirect);
  useLeaveWhenSignedIn(redirectTo);

  return (
    <AuthLayout
      title={m.auth.signInTitle}
      description={m.auth.signInDescription}
    >
      <SignInForm redirectTo={redirectTo} />
    </AuthLayout>
  );
}

/**
 * Someone already signed in who comes back here, with the back button for
 * instance, goes on to the requested page (spec ACC-007). Guests stay: they
 * come here to sign in to an existing account.
 */
function useLeaveWhenSignedIn(redirectTo: string) {
  const { data } = authClient.useSession();
  const signedIn = data != null && data.user.isAnonymous !== true;
  const navigate = useNavigate();
  useEffect(() => {
    if (signedIn) {
      void navigate({ href: redirectTo, replace: true });
    }
  }, [signedIn, redirectTo, navigate]);
}
