export const PH_PHONE_REGEX = /^\+63\s?\d{3}\s?\d{3}\s?\d{4}$/;

const INTERNATIONAL_PHONE_CHARS = /^\+?[0-9\s\-()]{7,24}$/;

export function isStrictInternationalPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!INTERNATIONAL_PHONE_CHARS.test(trimmed)) {
    return false;
  }
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}
