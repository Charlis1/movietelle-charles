import { HostSlugScope } from "@/components/providers/host-slug-scope";
import type { ReactNode } from "react";

export default async function HostSlugRouteLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <HostSlugScope slug={slug}>{children}</HostSlugScope>;
}
