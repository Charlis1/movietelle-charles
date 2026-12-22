"use client";

import { useOrganizationScope } from "@/components/providers/organization-provider";
import { DropdownMenu } from "@/components/ui/dropdown";
import { hostDeskHref } from "@/lib/host-desk-path";
import { httpListHostMemberships } from "@/services/http/memberships-api";
import { useQuery } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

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
  return rest.length > 0 ? rest : "/dashboard";
}

export function HostWorkspaceSwitcher() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const { hostSlug } = useOrganizationScope();
  const query = useQuery({
    queryKey: ["host-memberships"],
    queryFn: httpListHostMemberships,
  });

  const memberships = query.data ?? [];
  const current =
    memberships.find((entry) => entry.slug === hostSlug) ?? memberships[0];

  if (query.isPending || memberships.length === 0) {
    return null;
  }

  const deskPath = deskPathFromPathname(pathname, hostSlug);

  return (
    <div className="mb-2">
      <DropdownMenu
        label={current?.name ?? "Host workspace"}
        icon={<Building2 className="size-3.5 text-muted" aria-hidden />}
        variant="ghost"
        size="sm"
        align="left"
        side="top"
        items={[
          ...memberships.map((membership) => ({
            label: membership.name,
            onSelect: () =>
              router.push(hostDeskHref(membership.slug, deskPath)),
          })),
          {
            label: "List another host",
            onSelect: () => router.push("/become-a-host?new=1"),
          },
        ]}
      />
    </div>
  );
}
