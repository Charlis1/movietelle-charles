const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PATH_PREFIX = /^\[[^\]]+\]\s*/;

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

/**
 * Turns raw auth-provider text (for example "[body.email] Invalid email
 * address") into a message a person can act on.
 */
export function friendlyAuthMessage(
  message: string | null | undefined,
  fallback: string,
): string {
  const raw = message?.trim();
  if (!raw) {
    return fallback;
  }
  const cleaned = raw.replace(PATH_PREFIX, "").trim();
  if (/invalid email or password|incorrect email or password/i.test(cleaned)) {
    return "Incorrect email or password.";
  }
  if (/invalid email/i.test(cleaned)) {
    return "Enter a valid email address.";
  }
  if (/already exist|already registered/i.test(cleaned)) {
    return "An account with this email already exists. Sign in instead.";
  }
  if (/password/i.test(cleaned) && /(short|at least|length)/i.test(cleaned)) {
    return "Use a password of at least 8 characters.";
  }
  return cleaned || fallback;
}
