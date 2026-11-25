import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import { Plus } from "lucide-react";
import { api } from "#convex/_generated/api";
import { Button } from "#/components/ui/button";
import { Field, FieldError, FieldLabel } from "#/components/ui/field";
import { Input } from "#/components/ui/input";
import { m } from "#/i18n";
import { notifyError } from "#/lib/notify";
import { submitForm } from "#/components/form/submit-form";

export function CreateGroupForm() {
  const createGroup = useMutation(api.groups.create);
  const navigate = useNavigate();

  const form = useForm({
    defaultValues: { name: "" },
    onSubmit: async ({ value }) => {
      try {
        const groupId = await createGroup({ name: value.name });
        await navigate({ to: "/groups/$groupId", params: { groupId } });
      } catch (error) {
        notifyError(error);
      }
    },
  });

  return (
    <form
      noValidate
      onSubmit={(event) => void submitForm(form, event)}
      className="rounded-3xl border-2 border-dashed border-input p-5"
    >
      <form.Field
        name="name"
        validators={{
          onSubmit: ({ value }) =>
            value.trim() ? undefined : m.groups.validation.nameRequired,
        }}
      >
        {(field) => {
          const error = field.state.meta.errors[0] as string | undefined;
          return (
            <Field data-invalid={!!error}>
              <FieldLabel
                htmlFor="new-group-name"
                className="lettering text-xl"
              >
                {m.groups.createLabel}
              </FieldLabel>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Input
                  id="new-group-name"
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  onBlur={field.handleBlur}
                  placeholder={m.groups.createPlaceholder}
                  maxLength={80}
                  aria-invalid={!!error}
                  aria-describedby={error ? "new-group-name-error" : undefined}
                />
                <form.Subscribe selector={(state) => state.isSubmitting}>
                  {(isSubmitting) => (
                    <Button type="submit" disabled={isSubmitting}>
                      <Plus aria-hidden="true" />
                      {m.groups.create}
                    </Button>
                  )}
                </form.Subscribe>
              </div>
              {error && (
                <FieldError id="new-group-name-error">{error}</FieldError>
              )}
            </Field>
          );
        }}
      </form.Field>
    </form>
  );
}
