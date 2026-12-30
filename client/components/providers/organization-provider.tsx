"use client";

import { createContext, useContext, type ReactNode } from "react";

type OrganizationContextValue = {
  hostSlug: string | null;
  publicBasePath: string;
};

const OrganizationContext = createContext<OrganizationContextValue>({
  hostSlug: null,
  publicBasePath: "",
});

export function OrganizationScopeProvider({
  children,
}: {
  hostSlug?: string | null;
  children: ReactNode;
}) {
  return (
    <OrganizationContext.Provider value={{ hostSlug: null, publicBasePath: "" }}>
      {children}
    </OrganizationContext.Provider>
  );
}

export function OrganizationProvider({ children }: { children: ReactNode }) {
  return (
    <OrganizationContext.Provider value={{ hostSlug: null, publicBasePath: "" }}>
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganizationScope(): OrganizationContextValue {
  return useContext(OrganizationContext);
}
