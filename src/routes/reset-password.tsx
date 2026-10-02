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
import { validatePassword } from "#/features/auth/validation";
import { m } from "#/i18n";
import { authClient } from "#/lib/auth-client";

type ResetSearch = { token?: string; error?: string };

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>): ResetSearch => ({
    token: typeof search.token === "string" ? search.token : undefined,
    error: typeof search.error === "string" ? search.error : undefined,
  }),
  head: () => ({ meta: [{ title: m.auth.resetTitle }] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token, error } = Route.useSearch();
  const [message, setMessage] = useState<FormMessageState>(null);
  const [done, setDone] = useState(false);

  const form = useForm({
    defaultValues: { password: "" },
    onSubmit: async ({ value }) => {
      if (!token) {
        return;
      }
      setMessage(null);
      const result = await authClient.resetPassword({
        newPassword: value.password,
        token,
      });
      if (result.error) {
        setMessage({ tone: "error", text: getAuthErrorMessage(result.error) });
        return;
      }
      setDone(true);
      setMessage({ tone: "success", text: m.auth.resetDone });
    },
  });

  const backLink = (
    <Link
      to="/login"
      className="text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
    >
      {m.auth.backToSignIn}
    </Link>
  );

  if (!token || error) {
    return (
      <AuthLayout title={m.auth.resetTitle}>
        <div className="flex flex-col gap-4">
          <FormMessage message={{ tone: "error", text: m.auth.resetInvalid }} />
          {backLink}
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={m.auth.resetTitle}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <FieldGroup>
          <FormMessage message={message} />
          {!done && (
            <>
              <form.Field
                name="password"
                validators={{ onBlur: validatePassword }}
              >
                {(field) => (
                  <TextField
                    field={field}
                    label={m.auth.newPassword}
                    description={m.auth.passwordHint}
                    type="password"
                    autoComplete="new-password"
                    required
                  />
                )}
              </form.Field>
              <form.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting && <Spinner aria-hidden="true" />}
                    {m.auth.resetPassword}
                  </Button>
                )}
              </form.Subscribe>
            </>
          )}
          {backLink}
        </FieldGroup>
      </form>
    </AuthLayout>
  );
}
