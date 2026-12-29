"use client";

import { useSyncExternalStore } from "react";
import {
  organizationSlug,
  subscribeOrganizationSlug,
} from "@/services/repositories/organization-headers";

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
