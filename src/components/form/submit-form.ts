import type { AnyFormApi } from "@tanstack/react-form";
import type { FormEvent } from "react";

/**
 * Submits a TanStack form from its `<form>` element, in a way that survives
 * browser and password-manager autofill.
 *
 * Autofill can blur a field before its value lands, which leaves a stale
 * `onBlur` error, and TanStack Form then rejects the first submit without
 * validating again. Some extensions also set values behind React's back.
 * So the DOM values are copied into the form and the fields are validated
 * again before submitting.
 *
 * When the form is refused, the first invalid field takes the focus, so a
 * screen reader announces it with its error.
 */
export async function submitForm(
  form: AnyFormApi,
  event: FormEvent<HTMLFormElement>,
) {
  event.preventDefault();
  const element = event.currentTarget;
  for (const [name, value] of new FormData(element)) {
    if (
      typeof value === "string" &&
      form.fieldInfo[name]?.instance &&
      form.getFieldValue(name) !== value
    ) {
      form.setFieldValue(name, value);
    }
  }
  await form.validateAllFields("blur");
  await form.handleSubmit();
  if (!form.state.isFieldsValid) {
    focusFirstInvalidField(form, element);
  }
}

function focusFirstInvalidField(form: AnyFormApi, element: HTMLFormElement) {
  const invalid = Array.from(element.elements).find(
    (control): control is HTMLInputElement =>
      control instanceof HTMLInputElement &&
      (form.getFieldMeta(control.name)?.errors.length ?? 0) > 0,
  );
  // After React has rendered the error, so it is part of the announcement.
  requestAnimationFrame(() => invalid?.focus());
}
