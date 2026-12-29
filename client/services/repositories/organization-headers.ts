const ORGANIZATION_HEADER = "X-Organization-Slug";

let slugOverride: string | null = null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function setOrganizationSlugOverride(slug: string | null): void {
  const normalized = slug?.trim().toLowerCase() ?? null;
  if (normalized === slugOverride) {
    return;
  }
  slugOverride = normalized;
  notifyListeners();
}

/**
 * The active host slug, or "" on platform-level pages. MovieTelle is a
 * single hosted multi-tenant deployment — tenants never deploy this
 * project — so there is no configured tenant slug: the slug comes only
 * from the `/hosts/[slug]` route (see HostSlugScope). "" means "no host
 * context": API calls omit the header and the server treats the request
 * as platform-wide (marketplace catalog) or derives the organization
 * from the record being accessed (booking, guest token).
 */
export function organizationSlug(): string {
  return slugOverride ?? "";
}

export function subscribeOrganizationSlug(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function organizationRequestHeaders(slug?: string | null): HeadersInit {
  const resolved = slug?.trim().toLowerCase() || organizationSlug();
  return resolved ? { [ORGANIZATION_HEADER]: resolved } : {};
}
