import { m } from "#/i18n";

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_NAME_LENGTH = 80;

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
  const trimmed = value.trim();
  if (!trimmed) {
    return m.auth.validation.nameRequired;
  }
  if (trimmed.length > MAX_NAME_LENGTH) {
    return m.auth.validation.nameTooLong;
  }
  return undefined;
}
