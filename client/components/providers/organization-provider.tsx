"use client";

import { hostDeskBaseFromSlug } from "@/lib/host-desk-path";
import { setOrganizationSlugOverride } from "@/services/repositories/organization-headers";
import {
  createContext,
  useContext,
  useLayoutEffect,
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

export function OrganizationScopeProvider({
  hostSlug,
  children,
}: {
  hostSlug: string | null;
  children: ReactNode;
}) {
  const normalized = hostSlug?.trim().toLowerCase() ?? null;
  const publicBasePath = normalized ? hostDeskBaseFromSlug(normalized) : "";

  useLayoutEffect(() => {
    setOrganizationSlugOverride(normalized);
    return () => setOrganizationSlugOverride(null);
  }, [normalized]);

  const value = useMemo(
    () => ({ hostSlug: normalized, publicBasePath }),
    [normalized, publicBasePath],
  );

  return (
    <OrganizationContext.Provider value={value}>
      {children}
    </OrganizationContext.Provider>
  );
}

export function OrganizationProvider({ children }: { children: ReactNode }) {
  return (
    <OrganizationScopeProvider hostSlug={null}>
      {children}
    </OrganizationScopeProvider>
  );
}

export function useOrganizationScope(): OrganizationContextValue {
  return useContext(OrganizationContext);
}
