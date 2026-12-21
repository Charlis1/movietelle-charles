"use client";

import { useOrganizationScope } from "@/components/providers/organization-provider";
import { hostDeskHref } from "@/lib/host-desk-path";
import { useCallback } from "react";

/** Staff desk links that stay scoped to the active host workspace. */
export function useHostDeskHref() {
  const { hostSlug } = useOrganizationScope();
  return useCallback(
    (deskPath: string) => hostDeskHref(hostSlug, deskPath),
    [hostSlug],
  );
}
