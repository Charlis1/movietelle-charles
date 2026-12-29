"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { useWorkspaceHydrationMode } from "@/components/providers/workspace-hydration-mode";
import { hostSlugFromPathname } from "@/lib/public-site-path";
import { organizationSlug } from "@/services/repositories/organization-headers";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

function PublicHostCatalogSyncInner() {
  const pathname = usePathname() ?? "";
  const routeHostSlug = hostSlugFromPathname(pathname);
  const hydrationMode = useWorkspaceHydrationMode();
  const { refreshSnapshotFromApi } = useAppData();
  const lastSlugRef = useRef<string | null>(null);

  useEffect(() => {
    if (hydrationMode !== "public-catalog") {
      return;
    }
    const slug = routeHostSlug ?? organizationSlug();
    if (slug === lastSlugRef.current) {
      return;
    }
    lastSlugRef.current = slug;
    void refreshSnapshotFromApi().catch(() => {});
  }, [routeHostSlug, hydrationMode, refreshSnapshotFromApi]);

  return null;
}

export function PublicHostCatalogSync() {
  return (
    <Suspense fallback={null}>
      <PublicHostCatalogSyncInner />
    </Suspense>
  );
}
