const STAFF_PREFIXES = [
  "/dashboard",
  "/reservations",
  "/guests",
  "/payments",
  "/rooms",
  "/calendar",
  "/settings",
  "/admin",
] as const;

export function hostSlugFromPathname(pathname: string): string | null {
  const match = pathname.match(/^\/hosts\/([^/]+)(?:\/|$)/);
  if (!match?.[1]) {
    return null;
  }
  try {
    return decodeURIComponent(match[1]).trim().toLowerCase();
  } catch {
    return null;
  }
}

export function publicSiteBase(pathname: string): string {
  const slug = hostSlugFromPathname(pathname);
  return slug ? `/hosts/${slug}` : "";
}

export function isStaffWorkspacePath(pathname: string): boolean {
  return STAFF_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
