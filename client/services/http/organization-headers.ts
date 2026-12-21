const ORGANIZATION_HEADER = "X-Organization-Slug";

let slugOverride: string | null = null;

export function setOrganizationSlugOverride(slug: string | null): void {
  slugOverride = slug?.trim().toLowerCase() ?? null;
}

export function organizationSlug(): string {
  if (slugOverride) {
    return slugOverride;
  }
  const fromEnv =
    process.env.NEXT_PUBLIC_ORGANIZATION_SLUG?.trim().toLowerCase();
  return fromEnv && fromEnv.length > 0 ? fromEnv : "default";
}

export function organizationRequestHeaders(slug?: string | null): HeadersInit {
  const resolved = slug?.trim().toLowerCase();
  return {
    [ORGANIZATION_HEADER]:
      resolved && resolved.length > 0 ? resolved : organizationSlug(),
  };
}
