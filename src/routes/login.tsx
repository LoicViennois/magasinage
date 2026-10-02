import { createFileRoute, redirect } from "@tanstack/react-router";
import { AlternativeSignIn } from "#/features/auth/alternative-sign-in";
import { AuthLayout } from "#/features/auth/auth-layout";
import { sanitizeRedirect } from "#/features/auth/redirect";
import { needsAdmin } from "#/features/auth/setup-status";
import { SignInForm } from "#/features/auth/sign-in-form";
import { m } from "#/i18n";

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

  return (
    <AuthLayout
      title={m.auth.signInTitle}
      description={m.auth.signInDescription}
    >
      <div className="flex flex-col gap-6">
        <SignInForm redirectTo={redirectTo} />
        <AlternativeSignIn redirectTo={redirectTo} />
      </div>
    </AuthLayout>
  );
}
