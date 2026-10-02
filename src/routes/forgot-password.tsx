import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { FormMessage } from "#/components/app/form-message";
import type { FormMessageState } from "#/components/app/form-message";
import { TextField } from "#/components/form/text-field";
import { Button } from "#/components/ui/button";
import { FieldGroup } from "#/components/ui/field";
import { Spinner } from "#/components/ui/spinner";
import { AuthLayout } from "#/features/auth/auth-layout";
import { getAuthErrorMessage } from "#/features/auth/errors";
import { validateEmail } from "#/features/auth/validation";
import { m } from "#/i18n";
import { authClient } from "#/lib/auth-client";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({ meta: [{ title: m.auth.forgotTitle }] }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [message, setMessage] = useState<FormMessageState>(null);
  const form = useForm({
    defaultValues: { email: "" },
    onSubmit: async ({ value }) => {
      setMessage(null);
      const { error } = await authClient.requestPasswordReset({
        email: value.email.trim(),
        redirectTo: "/reset-password",
      });
      // The same message is shown whether or not the account exists.
      setMessage(
        error && error.status === 429
          ? { tone: "error", text: getAuthErrorMessage(error) }
          : { tone: "success", text: m.auth.resetEmailSent },
      );
    },
  });

  return (
    <AuthLayout
      title={m.auth.forgotTitle}
      description={m.auth.forgotDescription}
    >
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
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Spinner aria-hidden="true" />}
                {m.auth.sendResetLink}
              </Button>
            )}
          </form.Subscribe>
          <Link
            to="/login"
            className="text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            {m.auth.backToSignIn}
          </Link>
        </FieldGroup>
      </form>
    </AuthLayout>
  );
}
