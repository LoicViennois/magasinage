import type { AnyFieldApi } from "@tanstack/react-form";
import type { ComponentProps } from "react";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "#/components/ui/field";
import { Input } from "#/components/ui/input";

type TextFieldProps = {
  field: AnyFieldApi;
  label: string;
  description?: string;
} & Omit<
  ComponentProps<typeof Input>,
  "id" | "name" | "value" | "onChange" | "onBlur"
>;

/**
 * A labelled input bound to a TanStack Form field, with accessible error
 * and description wiring.
 */
export function TextField({
  field,
  label,
  description,
  ...inputProps
}: TextFieldProps) {
  const id = `field-${field.name}`;
  const errors = field.state.meta.isTouched
    ? (field.state.meta.errors as Array<string | undefined>)
    : [];
  const invalid = errors.length > 0;
  const describedBy =
    [description ? `${id}-description` : null, invalid ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        name={field.name}
        value={field.state.value as string}
        onChange={(event) => field.handleChange(event.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        {...inputProps}
      />
      {description && (
        <FieldDescription id={`${id}-description`}>
          {description}
        </FieldDescription>
      )}
      {invalid && (
        <FieldError
          id={`${id}-error`}
          errors={errors.map((message) => ({ message }))}
        />
      )}
    </Field>
  );
}
