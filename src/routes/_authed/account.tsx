import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { api } from "#convex/_generated/api";
import { RoutePending } from "#/components/app/route-status";
import { Badge } from "#/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";
import { AlternativeSignIn } from "#/features/auth/alternative-sign-in";
import { SignupInviteSection } from "#/features/auth/signup-invite-section";
import { SignUpForm } from "#/features/auth/sign-up-form";
import { m } from "#/i18n";

export const Route = createFileRoute("/_authed/account")({
  head: () => ({ meta: [{ title: m.auth.account }] }),
  component: AccountPage,
});

function AccountPage() {
  const me = useQuery(api.users.me);
  if (!me) {
    return <RoutePending />;
  }

  if (me.kind !== "guest") {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          {m.auth.account}
        </h1>
        <Card>
          <CardHeader>
            <CardTitle>{me.name}</CardTitle>
            <CardDescription>{me.email}</CardDescription>
          </CardHeader>
          {me.kind === "admin" && (
            <CardContent>
              <Badge variant="secondary">Admin</Badge>
            </CardContent>
          )}
        </Card>
        {me.kind === "admin" && <SignupInviteSection />}
      </div>
    );
  }

  // Guests turn their invite-link session into an account. Better Auth
  // links the two, and their groups move to the new account.
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {m.guest.accountTitle}
        </h1>
        <p className="text-sm text-muted-foreground">
          {m.guest.accountDescription}
        </p>
      </div>
      <SignUpForm
        redirectTo="/"
        defaultName={me.name}
        verifyMessage={m.guest.verifyFromThisBrowser}
      />
      <AlternativeSignIn redirectTo="/" />
      <Link
        to="/login"
        search={{ redirect: "/" }}
        className="text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        {m.guest.signInInstead}
      </Link>
    </div>
  );
}
