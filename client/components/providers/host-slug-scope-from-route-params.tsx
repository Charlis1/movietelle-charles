"use client";

import { HostSlugScope } from "@/components/providers/host-slug-scope";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";

export function HostSlugScopeFromRouteParams({
  children,
}: {
  children: ReactNode;
}) {
  const params = useParams();
  const rawSlug = params?.slug;
  const slug = typeof rawSlug === "string" ? rawSlug : null;
  if (!slug) {
    return null;
  }
  return <HostSlugScope slug={slug}>{children}</HostSlugScope>;
}
