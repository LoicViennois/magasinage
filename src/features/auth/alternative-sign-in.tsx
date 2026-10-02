import { useState } from "react";
import { useQuery } from "convex/react";
import { Mail } from "lucide-react";
import { api } from "#convex/_generated/api";
import { FormMessage } from "#/components/app/form-message";
import type { FormMessageState } from "#/components/app/form-message";
import { Button } from "#/components/ui/button";
import { Field, FieldLabel, FieldSeparator } from "#/components/ui/field";
import { Input } from "#/components/ui/input";
import { m } from "#/i18n";
import { authClient } from "#/lib/auth-client";
import { getAuthErrorMessage } from "./errors";
import { validateEmail } from "./validation";

/**
 * Google and magic-link sign-in, shown only when the backend has the
 * matching credentials.
 */
export function AlternativeSignIn({ redirectTo }: { redirectTo: string }) {
  const methods = useQuery(api.auth.getSignInMethods);
  const [message, setMessage] = useState<FormMessageState>(null);
  const [pending, setPending] = useState(false);
  const [email, setEmail] = useState("");

  if (!methods || (!methods.google && !methods.email)) {
    return null;
  }

  const sendMagicLink = async () => {
    const invalid = validateEmail({ value: email });
    if (invalid) {
      setMessage({ tone: "error", text: invalid });
      return;
    }
    setPending(true);
    const { error } = await authClient.signIn.magicLink({
      email: email.trim(),
      callbackURL: redirectTo,
    });
    setPending(false);
    setMessage(
      error
        ? { tone: "error", text: getAuthErrorMessage(error) }
        : { tone: "success", text: m.auth.magicLinkSent },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <FieldSeparator>{m.auth.or}</FieldSeparator>
      <FormMessage message={message} />
      {methods.google && (
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            void authClient.signIn.social({
              provider: "google",
              callbackURL: redirectTo,
            })
          }
        >
          {m.auth.continueWithGoogle}
        </Button>
      )}
      {methods.email && (
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void sendMagicLink();
          }}
        >
          <Field>
            <FieldLabel htmlFor="magic-link-email">{m.auth.email}</FieldLabel>
            <Input
              id="magic-link-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Button type="submit" variant="outline" disabled={pending}>
            <Mail aria-hidden="true" />
            {m.auth.sendMagicLink}
          </Button>
        </form>
      )}
    </div>
  );
}
