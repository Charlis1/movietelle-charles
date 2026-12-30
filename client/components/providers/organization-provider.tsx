"use client";

import { listHostMemberships } from "@/controllers/memberships-controller";
import { authClient } from "@/lib/auth/client";
import { hostDeskBaseFromSlug } from "@/lib/host-desk-path";
import { setOrganizationSlugOverride } from "@/services/repositories/organization-headers";
import { useQuery } from "@tanstack/react-query";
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
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const memberships = useQuery({
    queryKey: ["host-memberships", userId],
    queryFn: listHostMemberships,
    enabled: Boolean(userId),
  });
  const slug = memberships.data?.[0]?.slug ?? null;

  return (
    <OrganizationScopeProvider hostSlug={slug}>
      {children}
    </OrganizationScopeProvider>
  );
}

export function useOrganizationScope(): OrganizationContextValue {
  return useContext(OrganizationContext);
}
