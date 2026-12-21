"use client";

import { hostSlugFromPathname, publicSiteBase } from "@/lib/public-site-path";
import { setOrganizationSlugOverride } from "@/services/http/organization-headers";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";

type OrganizationContextValue = {
  hostSlug: string | null;
  publicBasePath: string;
};

const OrganizationContext = createContext<OrganizationContextValue>({
  hostSlug: null,
  publicBasePath: "",
});

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const hostSlug = hostSlugFromPathname(pathname);
  const publicBasePath = publicSiteBase(pathname);

  useEffect(() => {
    setOrganizationSlugOverride(hostSlug);
    return () => setOrganizationSlugOverride(null);
  }, [hostSlug]);

  const value = useMemo(
    () => ({ hostSlug, publicBasePath }),
    [hostSlug, publicBasePath],
  );

  return (
    <OrganizationContext.Provider value={value}>
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganizationScope(): OrganizationContextValue {
  return useContext(OrganizationContext);
}
