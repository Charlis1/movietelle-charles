"use client";

import { HostWorkspacePicker } from "@/components/admin/host-workspace-picker";
import { PageSkeleton } from "@/components/ui/skeleton";
import { listHostMemberships } from "@/controllers/memberships-controller";
import { fetchPlatformSession } from "@/controllers/platform-controller";
import { authClient } from "@/lib/auth/client";
import { hostDeskHref } from "@/lib/host-desk-path";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

function HostDeskRedirectInner({ deskPath }: { deskPath: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();
  const deskPathWithQuery = queryString
    ? `${deskPath}?${queryString}`
    : deskPath;

  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;

  const query = useQuery({
    queryKey: ["host-memberships", userId],
    queryFn: listHostMemberships,
    enabled: Boolean(userId),
  });

  const memberships = query.data;
  const noMemberships =
    query.isSuccess && (!memberships || memberships.length === 0);

  const platformQuery = useQuery({
    queryKey: ["platform-session", userId],
    queryFn: fetchPlatformSession,
    enabled: Boolean(userId),
  });

  useEffect(() => {
    if (platformQuery.data?.platformAdmin && deskPath === "/dashboard") {
      router.replace("/platform");
      return;
    }
    if (memberships && memberships.length === 1) {
      router.replace(hostDeskHref(memberships[0].slug, deskPathWithQuery));
      return;
    }
    if (noMemberships && platformQuery.data?.platformAdmin) {
      router.replace("/platform");
    }
  }, [
    deskPath,
    memberships,
    noMemberships,
    platformQuery.data?.platformAdmin,
    deskPathWithQuery,
    router,
  ]);

  if (query.isPending || platformQuery.isPending) {
    return <PageSkeleton />;
  }

  if (query.isError) {
    return (
      <HostWorkspacePicker
        deskPath={deskPathWithQuery}
        errorMessage="Sign in to access a host workspace, or ask your administrator for access."
      />
    );
  }

  if (noMemberships && platformQuery.data?.platformAdmin) {
    return <PageSkeleton />;
  }

  if (!memberships || memberships.length === 0) {
    return (
      <HostWorkspacePicker
        deskPath={deskPathWithQuery}
        errorMessage="No host workspace is linked to your account yet. Open List your properties to register, or sign out and back in after an admin adds you."
      />
    );
  }

  if (memberships.length === 1) {
    return <PageSkeleton />;
  }

  return (
    <HostWorkspacePicker
      deskPath={deskPathWithQuery}
      memberships={memberships}
    />
  );
}

export function HostDeskRedirect({ deskPath }: { deskPath: string }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HostDeskRedirectInner deskPath={deskPath} />
    </Suspense>
  );
}
