"use client";

import { OrganizationScopeProvider } from "@/components/providers/organization-provider";
import type { ReactNode } from "react";

export function HostSlugScope({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  let normalized = slug.trim().toLowerCase();
  try {
    normalized = decodeURIComponent(normalized).trim().toLowerCase();
  } catch {
    // Malformed escape sequence: fall back to the trimmed slug.
  }
  return (
    <OrganizationScopeProvider hostSlug={normalized}>
      {children}
    </OrganizationScopeProvider>
  );
}
