import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { FormMessage } from "#/components/app/form-message";
import type { FormMessageState } from "#/components/app/form-message";
import { TextField } from "#/components/form/text-field";
import { Button } from "#/components/ui/button";
import { FieldGroup } from "#/components/ui/field";
import { Spinner } from "#/components/ui/spinner";
import { m } from "#/i18n";
import { authClient } from "#/lib/auth-client";
import { getAuthErrorMessage } from "./errors";
import { useAfterSignIn } from "./use-after-sign-in";
import { validateEmail, validateName, validatePassword } from "./validation";

export function SignUpForm({
  redirectTo,
  submitLabel = m.auth.signUp,
  defaultName = "",
  verifyMessage = m.auth.verifyEmailSent,
}: {
  redirectTo: string;
  submitLabel?: string;
  defaultName?: string;
  verifyMessage?: string;
}) {
  const [message, setMessage] = useState<FormMessageState>(null);
  const afterSignIn = useAfterSignIn(redirectTo);

  const form = useForm({
    defaultValues: { name: defaultName, email: "", password: "" },
    onSubmit: async ({ value }) => {
      setMessage(null);
      const { data, error } = await authClient.signUp.email({
        name: value.name.trim(),
        email: value.email.trim(),
        password: value.password,
        callbackURL: redirectTo,
      });
      if (error) {
        setMessage({ tone: "error", text: getAuthErrorMessage(error) });
        return;
      }
      // With email verification on, sign-up returns no session token.
      if (!data.token) {
        setMessage({ tone: "success", text: verifyMessage });
        form.reset();
        return;
      }
      await afterSignIn();
    },
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <FormMessage message={message} />
        <form.Field name="name" validators={{ onBlur: validateName }}>
          {(field) => (
            <TextField
              field={field}
              label={m.auth.name}
              autoComplete="name"
              required
            />
          )}
        </form.Field>
        <form.Field name="email" validators={{ onBlur: validateEmail }}>
          {(field) => (
            <TextField
              field={field}
              label={m.auth.email}
              type="email"
              autoComplete="email"
              required
            />
          )}
        </form.Field>
        <form.Field name="password" validators={{ onBlur: validatePassword }}>
          {(field) => (
            <TextField
              field={field}
              label={m.auth.password}
              description={m.auth.passwordHint}
              type="password"
              autoComplete="new-password"
              required
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting && <Spinner aria-hidden="true" />}
              {submitLabel}
            </Button>
          )}
        </form.Subscribe>
      </FieldGroup>
    </form>
  );
}
