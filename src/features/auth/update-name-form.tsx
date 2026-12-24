import { useForm } from "@tanstack/react-form";
import { useMutation } from "convex/react";
import { api } from "#convex/_generated/api";
import { Button } from "#/components/ui/button";
import { Field, FieldError, FieldLabel } from "#/components/ui/field";
import { Input } from "#/components/ui/input";
import { Spinner } from "#/components/ui/spinner";
import { useIsLive } from "#/features/offline/queries";
import { m } from "#/i18n";
import { authClient } from "#/lib/auth-client";
import { notifyError, notifySuccess } from "#/lib/notify";
import { MAX_NAME_LENGTH, validateName } from "./validation";
import { submitForm } from "#/components/form/submit-form";

export function UpdateNameForm({ currentName }: { currentName: string }) {
  const updateName = useMutation(api.users.updateName);
  const live = useIsLive();

  const form = useForm({
    defaultValues: { name: currentName },
    onSubmit: async ({ value }) => {
      const trimmed = value.name.trim();
      try {
        await updateName({ name: trimmed });
        // Keep Better Auth's user record in sync so future auth triggers do not
        // overwrite the updated name.
        await authClient.updateUser({ name: trimmed });
        form.setFieldValue("name", trimmed);
        notifySuccess(m.auth.nameUpdated);
      } catch (error) {
        notifyError(error);
      }
    },
  });

  return (
    <form noValidate onSubmit={(event) => void submitForm(form, event)}>
      <form.Field
        name="name"
        validators={{
          onSubmit: validateName,
        }}
      >
        {(field) => {
          const error = field.state.meta.errors[0] as string | undefined;
          return (
            <Field data-invalid={!!error}>
              <FieldLabel htmlFor="account-name">{m.auth.name}</FieldLabel>
              <div className="flex gap-2">
                <Input
                  id="account-name"
                  name={field.name}
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  onBlur={field.handleBlur}
                  autoComplete="name"
                  maxLength={MAX_NAME_LENGTH}
                  aria-invalid={!!error}
                  aria-describedby={error ? "account-name-error" : undefined}
                />
                <form.Subscribe
                  selector={(state) => ({
                    isSubmitting: state.isSubmitting,
                    unchanged: state.values.name.trim() === currentName,
                  })}
                >
                  {({ isSubmitting, unchanged }) => (
                    <Button
                      type="submit"
                      disabled={!live || isSubmitting || unchanged}
                    >
                      {isSubmitting && <Spinner aria-hidden="true" />}
                      {m.common.save}
                    </Button>
                  )}
                </form.Subscribe>
              </div>
              {error && (
                <FieldError id="account-name-error">{error}</FieldError>
              )}
            </Field>
          );
        }}
      </form.Field>
    </form>
  );
}
