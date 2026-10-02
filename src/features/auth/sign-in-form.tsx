import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { Link } from "@tanstack/react-router";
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
import { validateEmail } from "./validation";

export function SignInForm({ redirectTo }: { redirectTo: string }) {
  const [message, setMessage] = useState<FormMessageState>(null);
  const afterSignIn = useAfterSignIn(redirectTo);

  const form = useForm({
    defaultValues: { email: "", password: "" },
    onSubmit: async ({ value }) => {
      setMessage(null);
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
        event.preventDefault();
        void form.handleSubmit();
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
              autoComplete="email"
              required
            />
          )}
        </form.Field>
        <form.Field
          name="password"
          validators={{
            onBlur: ({ value }) =>
              value ? undefined : m.auth.validation.passwordTooShort,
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
            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting && <Spinner aria-hidden="true" />}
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
      </FieldGroup>
    </form>
  );
}
