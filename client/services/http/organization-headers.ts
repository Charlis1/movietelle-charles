import { useSyncExternalStore } from "react";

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

export function organizationSlug(): string {
  if (slugOverride) {
    return slugOverride;
  }
  const fromEnv =
    process.env.NEXT_PUBLIC_ORGANIZATION_SLUG?.trim().toLowerCase();
  return fromEnv && fromEnv.length > 0 ? fromEnv : "default";
}

function subscribeOrganizationSlug(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Reactive subscription to the active X-Organization-Slug value.
 * Single source of truth shared by API headers, AppDataProvider, Realtime,
 * and tenant-scoped React Query keys.
 */
export function useActiveOrganizationSlug(): string {
  return useSyncExternalStore(
    subscribeOrganizationSlug,
    organizationSlug,
    organizationSlug,
  );
}

export function organizationRequestHeaders(slug?: string | null): HeadersInit {
  const resolved = slug?.trim().toLowerCase();
  return {
    [ORGANIZATION_HEADER]:
      resolved && resolved.length > 0 ? resolved : organizationSlug(),
  };
}
