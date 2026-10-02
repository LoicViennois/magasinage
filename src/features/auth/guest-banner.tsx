import { Link } from "@tanstack/react-router";
import { UserPlus } from "lucide-react";
import { Alert, AlertDescription } from "#/components/ui/alert";
import { buttonVariants } from "#/components/ui/button";
import { m } from "#/i18n";

/**
 * Invites guests to turn their device-bound session into an account.
 */
export function GuestBanner() {
  return (
    <Alert role="note">
      <UserPlus aria-hidden="true" />
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>{m.guest.banner}</p>
        <Link to="/account" className={buttonVariants({ size: "sm" })}>
          {m.guest.createAccount}
        </Link>
      </AlertDescription>
    </Alert>
  );
}
