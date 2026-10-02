import { createFileRoute, redirect } from "@tanstack/react-router";
import { AuthLayout } from "#/features/auth/auth-layout";
import { needsAdmin } from "#/features/auth/setup-status";
import { SignUpForm } from "#/features/auth/sign-up-form";
import { m } from "#/i18n";

/**
 * First launch only: the account created here becomes the admin.
 */
export const Route = createFileRoute("/setup")({
  beforeLoad: async ({ context }) => {
    if (!(await needsAdmin(context.queryClient))) {
      throw redirect({ to: "/login" });
    }
  },
  head: () => ({ meta: [{ title: m.setup.title }] }),
  component: SetupPage,
});

function SetupPage() {
  return (
    <AuthLayout title={m.setup.title} description={m.setup.description}>
      <SignUpForm redirectTo="/" submitLabel={m.setup.submit} />
    </AuthLayout>
  );
}
