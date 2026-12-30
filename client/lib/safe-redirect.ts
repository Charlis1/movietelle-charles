const BASE = "http://movietelle.local";

/**
 * Only allow same-origin, absolute-path redirects. This rejects protocol-relative
 * values (`//evil.example`) and backslash variants that browsers normalize into
 * cross-origin URLs.
 */
export function safeRedirectPath(
  value: string | null | undefined,
  fallback = "/admin/dashboard",
): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return fallback;
  }
  try {
    const url = new URL(value, BASE);
    if (url.origin !== BASE) {
      return fallback;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
