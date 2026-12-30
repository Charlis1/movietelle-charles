"use client";

import { useOrganizationScope } from "@/components/providers/organization-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { listHostMemberships } from "@/controllers/memberships-controller";
import { authClient } from "@/lib/auth/client";
import { formatOrganizationRole } from "@/lib/organization-role";
import { useQuery } from "@tanstack/react-query";
import { Shield } from "lucide-react";
import { usePathname } from "next/navigation";

export function HostWorkspaceSwitcher() {
  const pathname = usePathname() ?? "/";
  const { hostSlug } = useOrganizationScope();
  const isPlatformConsole =
    pathname === "/admin/platform" ||
    pathname.startsWith("/admin/platform/") ||
    pathname === "/platform" ||
    pathname.startsWith("/platform/");
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const query = useQuery({
    queryKey: ["host-memberships", userId],
    queryFn: listHostMemberships,
    enabled: Boolean(userId) && !isPlatformConsole,
  });

  if (isPlatformConsole) {
    return (
      <div className="flex min-w-0 items-center gap-2.5 px-1.5 py-1.5">
        <span
          aria-hidden
          className="flex size-8 shrink-0 select-none items-center justify-center rounded-control bg-ink text-surface"
        >
          <Shield className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-ink">
            Movietelle
          </span>
          <span className="block truncate text-[11px] font-normal text-muted">
            Platform admin
          </span>
        </span>
      </div>
    );
  }

  const isLoading = sessionPending || (Boolean(userId) && query.isPending);
  const memberships = query.data ?? [];
  const current = hostSlug
    ? memberships.find((entry) => entry.slug === hostSlug)
    : memberships[0];

  if (isLoading) {
    return (
      <div
        className="flex min-w-0 items-center gap-2.5 px-1.5 py-1.5"
        aria-busy="true"
        aria-label="Loading workspace"
      >
        <Skeleton className="size-8 shrink-0 rounded-control" />
        <span className="min-w-0 flex-1 space-y-0.5">
          <Skeleton as="span" className="block w-fit text-xs font-semibold">
            Workspace name
          </Skeleton>
          <Skeleton as="span" className="block w-fit text-[11px] font-normal">
            Owner
          </Skeleton>
        </span>
      </div>
    );
  }

  if (memberships.length === 0) {
    return null;
  }

  return (
    <div className="flex min-w-0 items-center gap-2.5 px-1.5 py-1.5">
      <span
        aria-hidden
        className="flex size-8 shrink-0 select-none items-center justify-center rounded-control bg-ink font-heading text-sm font-medium leading-none text-surface"
      >
        {(current?.name?.match(/[a-z0-9]/i)?.[0] ?? "H").toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-ink">
          {current?.name ?? "Workspace"}
        </span>
        <span className="block truncate text-[11px] font-normal text-muted">
          {current ? formatOrganizationRole(current.role) : "Host"}
        </span>
      </span>
    </div>
  );
}
