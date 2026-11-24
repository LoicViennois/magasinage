import { useRef, useState } from "react";
import { useForm } from "@tanstack/react-form";
import { Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { Mail } from "lucide-react";
import { api } from "#convex/_generated/api";
import { FormMessage } from "#/components/app/form-message";
import type { FormMessageState } from "#/components/app/form-message";
import { TextField } from "#/components/form/text-field";
import { Button } from "#/components/ui/button";
import { FieldGroup, FieldSeparator } from "#/components/ui/field";
import { Spinner } from "#/components/ui/spinner";
import { m } from "#/i18n";
import { authClient } from "#/lib/auth-client";
import { getAuthErrorMessage } from "./errors";
import { useAfterSignIn } from "./use-after-sign-in";
import { validateEmail } from "./validation";
import { submitForm } from "#/components/form/submit-form";

type Intent = "password" | "magic-link";

/**
 * One form for both ways to sign in, so password managers fill the email
 * and the password at once: "Sign in" uses the password, the second submit
 * button emails a sign-in link and ignores the password.
 */
export function SignInForm({ redirectTo }: { redirectTo: string }) {
  const [message, setMessage] = useState<FormMessageState>(null);
  const afterSignIn = useAfterSignIn(redirectTo);
  const methods = useQuery(api.auth.getSignInMethods);
  // Set from the submit button before validation, which reads it.
  const intent = useRef<Intent>("password");

  const form = useForm({
    defaultValues: { email: "", password: "" },
    onSubmit: async ({ value }) => {
      setMessage(null);
      if (intent.current === "magic-link") {
        const { error } = await authClient.signIn.magicLink({
          email: value.email.trim(),
          callbackURL: redirectTo,
        });
        setMessage(
          error
            ? { tone: "error", text: getAuthErrorMessage(error) }
            : { tone: "success", text: m.auth.magicLinkSent },
        );
        return;
      }
      const { error } = await authClient.signIn.email({
        email: value.email.trim(),
        password: value.password,
        callbackURL: redirectTo,
      });
      if (error) {
        setMessage({ tone: "error", text: getAuthErrorMessage(error) });
        return;
      }
      await afterSignIn();
    },
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        const submitter = event.nativeEvent.submitter;
        intent.current =
          submitter?.getAttribute("value") === "magic-link"
            ? "magic-link"
            : "password";
        void submitForm(form, event);
      }}
    >
      <FieldGroup>
        <FormMessage message={message} />
        <form.Field name="email" validators={{ onBlur: validateEmail }}>
          {(field) => (
            <TextField
              field={field}
              label={m.auth.email}
              type="email"
              autoComplete="username"
              required
            />
          )}
        </form.Field>
        <form.Field
          name="password"
          validators={{
            onBlur: ({ value }) =>
              value || intent.current === "magic-link"
                ? undefined
                : m.auth.validation.passwordTooShort,
          }}
        >
          {(field) => (
            <TextField
              field={field}
              label={m.auth.password}
              type="password"
              autoComplete="current-password"
              required
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button
              type="submit"
              value="password"
              disabled={isSubmitting}
              className="w-full"
            >
              {isSubmitting && intent.current === "password" && (
                <Spinner aria-hidden="true" />
              )}
              {m.auth.signIn}
            </Button>
          )}
        </form.Subscribe>
        <Link
          to="/forgot-password"
          className="text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          {m.auth.forgotPassword}
        </Link>
        {methods?.email && (
          <>
            <FieldSeparator>{m.auth.or}</FieldSeparator>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button
                  type="submit"
                  value="magic-link"
                  variant="outline"
                  disabled={isSubmitting}
                  className="w-full"
                >
                  {isSubmitting && intent.current === "magic-link" ? (
                    <Spinner aria-hidden="true" />
                  ) : (
                    <Mail aria-hidden="true" />
                  )}
                  {m.auth.sendMagicLink}
                </Button>
              )}
            </form.Subscribe>
          </>
        )}
      </FieldGroup>
    </form>
  );
}
