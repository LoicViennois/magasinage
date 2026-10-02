import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Copy, Link2, Trash2 } from "lucide-react";
import { api } from "#convex/_generated/api";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { locale, m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";

/**
 * Admin only: single-use links to create an account without joining a
 * group first.
 */
export function SignupInviteSection() {
  const [now] = useState(() => Date.now());
  const pending = useQuery(api.signupInvitations.listPending, { now });
  const create = useMutation(api.signupInvitations.create);
  const revoke = useMutation(api.signupInvitations.revoke);
  const [link, setLink] = useState<string | null>(null);

  const onCreate = async () => {
    try {
      const { token } = await create({});
      setLink(`${window.location.origin}/signup/${token}`);
    } catch (error) {
      notifyError(error);
    }
  };

  const onCopy = async () => {
    if (!link) {
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      notifySuccess(m.groups.copied);
    } catch (error) {
      notifyError(error);
    }
  };

  const formatDate = (timestamp: number) =>
    new Date(timestamp).toLocaleDateString(locale, {
      day: "numeric",
      month: "long",
    });

  return (
    <section aria-labelledby="signup-invite-heading" className="space-y-3">
      <h2 id="signup-invite-heading" className="text-lg font-medium">
        {m.signupInvite.sectionTitle}
      </h2>
      <p className="text-sm text-muted-foreground">
        {m.signupInvite.sectionHint}
      </p>
      {link && (
        <div className="flex gap-2">
          <Label htmlFor="signup-link" className="sr-only">
            {m.signupInvite.linkLabel}
          </Label>
          <Input
            id="signup-link"
            readOnly
            value={link}
            onFocus={(event) => event.target.select()}
          />
          <Button variant="outline" onClick={() => void onCopy()}>
            <Copy aria-hidden="true" />
            {m.groups.copy}
          </Button>
        </div>
      )}
      <Button variant="outline" onClick={() => void onCreate()}>
        <Link2 aria-hidden="true" />
        {m.signupInvite.create}
      </Button>
      {pending && pending.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {m.signupInvite.pending(pending.length)}
          </p>
          <ul className="divide-y rounded-lg border">
            {pending.map((invitation) => (
              <li
                key={invitation._id}
                className="flex items-center justify-between gap-3 px-4 py-2 text-sm"
              >
                <span>{formatDate(invitation.expiresAt)}</span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={m.signupInvite.revokeLink(
                    formatDate(invitation.expiresAt),
                  )}
                  onClick={() =>
                    void revoke({ invitationId: invitation._id }).catch(
                      notifyError,
                    )
                  }
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
