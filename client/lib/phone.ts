export const PH_PHONE_REGEX = /^\+63\s?\d{3}\s?\d{3}\s?\d{4}$/;

const E164_CHARS_REGEX = /^\+[0-9\s-]{8,24}$/;
const E164_COMPACT_REGEX = /^\+[1-9]\d{7,14}$/;
const PH_COMPACT_REGEX = /^\+63[1-9]\d{9}$/;

export function isStrictInternationalPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!E164_CHARS_REGEX.test(trimmed)) {
    return false;
  }
  const compact = trimmed.replace(/[\s-]/g, "");
  if (compact.startsWith("+63")) {
    return PH_COMPACT_REGEX.test(compact);
  }
  return E164_COMPACT_REGEX.test(compact);
}

const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

export function isStrictEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 160 || trimmed.includes("..")) {
    return false;
  }
  return STRICT_EMAIL_REGEX.test(trimmed);
}

export function isStrictPersonName(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 2 || /\d/.test(trimmed)) {
    return false;
  }
  const letters = trimmed.match(/\p{L}/gu);
  return (letters?.length ?? 0) >= 2;
}
