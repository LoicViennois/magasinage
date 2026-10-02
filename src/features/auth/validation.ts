import { m } from "#/i18n";

export const MIN_PASSWORD_LENGTH = 8;

export function validateEmail({ value }: { value: string }) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
    ? undefined
    : m.auth.validation.emailInvalid;
}

export function validatePassword({ value }: { value: string }) {
  return value.length >= MIN_PASSWORD_LENGTH
    ? undefined
    : m.auth.validation.passwordTooShort;
}

export function validateName({ value }: { value: string }) {
  return value.trim() ? undefined : m.auth.validation.nameRequired;
}
