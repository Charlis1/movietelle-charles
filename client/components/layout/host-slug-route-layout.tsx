import { HostSlugScopeFromRouteParams } from "@/components/providers/host-slug-scope-from-route-params";
import { Suspense, type ReactNode } from "react";

export default function HostSlugRouteLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense fallback={null}>
      <HostSlugScopeFromRouteParams>{children}</HostSlugScopeFromRouteParams>
    </Suspense>
  );
}
