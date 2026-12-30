"use client";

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

/**
 * Sets the active workspace for everything below it, and for API headers and
 * data loading through `setOrganizationSlugOverride`.
 */
export function OrganizationScopeProvider({
  hostSlug = null,
  children,
}: {
  hostSlug?: string | null;
  children: ReactNode;
}) {
  const normalized = hostSlug?.trim().toLowerCase() || null;

  useLayoutEffect(() => {
    setOrganizationSlugOverride(normalized);
    return () => setOrganizationSlugOverride(null);
  }, [normalized]);

  const value = useMemo(
    () => ({ hostSlug: normalized, publicBasePath: "" }),
    [normalized],
  );

  return (
    <OrganizationContext.Provider value={value}>
      {children}
    </OrganizationContext.Provider>
  );
}

/** Platform-level default: public pages have no active workspace. */
export function OrganizationProvider({ children }: { children: ReactNode }) {
  return (
    <OrganizationContext.Provider
      value={{ hostSlug: null, publicBasePath: "" }}
    >
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganizationScope(): OrganizationContextValue {
  return useContext(OrganizationContext);
}
