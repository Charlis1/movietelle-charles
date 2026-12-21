"use client";

import { HostWorkspacePicker } from "@/components/admin/host-workspace-picker";
import { PageSkeleton } from "@/components/ui/skeleton";
import { hostDeskHref } from "@/lib/host-desk-path";
import { httpListHostMemberships } from "@/services/http/memberships-api";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function HostDeskRedirect({ deskPath }: { deskPath: string }) {
  const router = useRouter();
  const query = useQuery({
    queryKey: ["host-memberships"],
    queryFn: httpListHostMemberships,
  });

  const memberships = query.data;

  useEffect(() => {
    if (!memberships || memberships.length !== 1) {
      return;
    }
    const target = hostDeskHref(memberships[0].slug, deskPath);
    router.replace(target);
  }, [memberships, deskPath, router]);

  if (query.isPending) {
    return <PageSkeleton />;
  }

  if (query.isError) {
    return (
      <HostWorkspacePicker
        deskPath={deskPath}
        errorMessage="Sign in to access a host workspace, or ask your administrator for access."
      />
    );
  }

  if (!memberships || memberships.length === 0) {
    return (
      <HostWorkspacePicker
        deskPath={deskPath}
        errorMessage="No host workspace is linked to your account yet. Open List your properties to register, or sign out and back in after an admin adds you."
      />
    );
  }

  if (memberships.length === 1) {
    return <PageSkeleton />;
  }

  return <HostWorkspacePicker deskPath={deskPath} memberships={memberships} />;
}
