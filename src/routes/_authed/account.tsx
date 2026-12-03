import { createFileRoute, Link } from "@tanstack/react-router";
import { api } from "#convex/_generated/api";
import { useCachedQuery } from "#/features/offline/queries";
import { RoutePending } from "#/components/app/route-status";
import { useSetAwningTitle } from "#/components/app/awning-title";
import { Badge } from "#/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";
import { AccountListSection } from "#/features/auth/account-list-section";
import { AlternativeSignIn } from "#/features/auth/alternative-sign-in";
import { SignupInviteSection } from "#/features/auth/signup-invite-section";
import { SignUpForm } from "#/features/auth/sign-up-form";
import { UpdateNameForm } from "#/features/auth/update-name-form";
import { EmojiCatalogSection } from "#/features/items/emoji-catalog-section";
import { m } from "#/i18n";

export const Route = createFileRoute("/_authed/account")({
  head: () => ({ meta: [{ title: m.auth.account }] }),
  component: AccountPage,
});

function AccountPage() {
  const me = useCachedQuery(api.users.me);
  // Registered users get "Account" on the awning, like a group's name.
  // Guests keep the app name: their page is about creating an account.
  useSetAwningTitle(me?.kind === "guest" ? undefined : m.auth.account);
  if (!me) {
    return <RoutePending />;
  }

  if (me.kind !== "guest") {
    return (
      <div className="flex flex-col gap-8">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle>{me.name}</CardTitle>
              {me.kind === "admin" && <Badge variant="sticker">Admin</Badge>}
            </div>
            <CardDescription>{me.email}</CardDescription>
          </CardHeader>
          <CardContent>
            <UpdateNameForm currentName={me.name} />
          </CardContent>
        </Card>
        {me.kind === "admin" && <SignupInviteSection />}
        {me.kind === "admin" && <AccountListSection />}
        {me.kind === "admin" && <EmojiCatalogSection />}
      </div>
    );
  }

  // Guests turn their invite-link session into an account. Better Auth
  // links the two, and their groups move to the new account.
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
      <div>
        <h1 className="lettering text-4xl leading-none">
          {m.guest.accountTitle}
        </h1>
        <p className="mt-3 text-pretty text-muted-foreground">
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
