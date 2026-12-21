const ORGANIZATION_HEADER = "X-Organization-Slug";

export function organizationSlug(): string {
  const fromEnv =
    process.env.NEXT_PUBLIC_ORGANIZATION_SLUG?.trim().toLowerCase();
  return fromEnv && fromEnv.length > 0 ? fromEnv : "default";
}

export function organizationRequestHeaders(): HeadersInit {
  return { [ORGANIZATION_HEADER]: organizationSlug() };
}
