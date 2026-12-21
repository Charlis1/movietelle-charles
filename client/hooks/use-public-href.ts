"use client";

import { useOrganizationScope } from "@/components/providers/organization-provider";
import { hostSlugFromPathname, publicSiteBase } from "@/lib/public-site-path";
import { usePathname } from "next/navigation";
import { useCallback, useMemo } from "react";

export function usePublicHref() {
  const { publicBasePath } = useOrganizationScope();
  const pathname = usePathname() ?? "";
  const base = publicBasePath || publicSiteBase(pathname);
  return useCallback(
    (path: string) => {
      const normalized = path.startsWith("/") ? path : `/${path}`;
      return `${base}${normalized}`;
    },
    [base],
  );
}

export function useRouteHostSlug(): string | null {
  const { hostSlug } = useOrganizationScope();
  const pathname = usePathname() ?? "";
  return useMemo(
    () => hostSlug ?? hostSlugFromPathname(pathname),
    [hostSlug, pathname],
  );
}
