"use client";

import { useOrganizationScope } from "@/components/providers/organization-provider";
import { useCallback } from "react";

export function usePublicHref() {
  const { publicBasePath } = useOrganizationScope();
  return useCallback(
    (path: string) => {
      const normalized = path.startsWith("/") ? path : `/${path}`;
      return `${publicBasePath}${normalized}`;
    },
    [publicBasePath],
  );
}
