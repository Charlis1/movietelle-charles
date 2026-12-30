"use client";

import { useOrganizationScope } from "@/components/providers/organization-provider";
import { DropdownMenu } from "@/components/ui/dropdown";
import { authClient } from "@/lib/auth/client";
import { hostDeskHref } from "@/lib/host-desk-path";
import { formatOrganizationRole } from "@/lib/organization-role";
import { useQuery } from "@tanstack/react-query";
import { Plus, Shield } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { listHostMemberships } from "@/controllers/memberships-controller";

function deskPathFromPathname(
  pathname: string,
  hostSlug: string | null,
): string {
  if (!hostSlug) {
    return "/dashboard";
  }
  const prefix = `/hosts/${hostSlug}`;
  if (!pathname.startsWith(prefix)) {
    return "/dashboard";
  }
  const rest = pathname.slice(prefix.length);
  // Property IDs belong to a single host; switching workspaces from a detail
  // page should land on the properties index instead of a guaranteed 404.
  if (/^\/admin\/properties\/[^/]+/.test(rest)) {
    return "/admin/properties";
  }
  return rest.length > 0 ? rest : "/dashboard";
}

export function HostWorkspaceSwitcher() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const { hostSlug } = useOrganizationScope();
  const isPlatformConsole =
    pathname === "/platform" || pathname.startsWith("/platform/");
  const { data: session } = authClient.useSession();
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

  const memberships = query.data ?? [];
  const current = hostSlug
    ? memberships.find((entry) => entry.slug === hostSlug)
    : undefined;

  if (query.isPending || memberships.length === 0) {
    return null;
  }

  const deskPath = deskPathFromPathname(pathname, hostSlug);

  return (
    <DropdownMenu
      ariaLabel="Switch host workspace"
      label={
        <span className="flex min-w-0 items-center gap-2.5 text-left">
          <span
            aria-hidden
            className="flex size-8 shrink-0 select-none items-center justify-center rounded-control bg-ink font-heading text-sm font-medium leading-none text-surface"
          >
            {(current?.name?.match(/[a-z0-9]/i)?.[0] ?? "H").toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-ink">
              {current?.name ?? "Switch workspace"}
            </span>
            <span className="block truncate text-[11px] font-normal text-muted">
              {current ? formatOrganizationRole(current.role) : "Platform desk"}
            </span>
          </span>
        </span>
      }
      variant="ghost"
      size="sm"
      align="left"
      side="bottom"
      matchTriggerWidth
      triggerClassName="h-auto w-full justify-between px-1.5 py-1.5 hover:bg-canvas"
      menuClassName="min-w-0"
      items={[
        ...memberships.map((membership) => ({
          label: membership.name,
          active: membership.slug === current?.slug,
          onSelect: () => router.push(hostDeskHref(membership.slug, deskPath)),
        })),
        ...(current?.role !== "staff"
          ? [
              {
                label: "List another host",
                icon: <Plus className="size-3.5" aria-hidden />,
                dividerBefore: true,
                tone: "primary" as const,
                onSelect: () => router.push("/become-a-host?new=1"),
              },
            ]
          : []),
      ]}
    />
  );
}
