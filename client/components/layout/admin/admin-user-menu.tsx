"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { useOrganizationScope } from "@/components/providers/organization-provider";
import { hostDeskHref } from "@/lib/host-desk-path";
import { Avatar } from "@/components/ui/avatar";
import { DropdownMenu } from "@/components/ui/dropdown";
import { ArrowUpRight, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";

export function AdminUserMenu() {
  const router = useRouter();
  const { hostSlug } = useOrganizationScope();
  const { data } = useAppData();
  const workspaceName = data.settings.propertyName;

  return (
    <div className="mt-2">
      <DropdownMenu
        ariaLabel="Workspace menu"
        variant="ghost"
        size="sm"
        side="top"
        align="left"
        triggerClassName="h-auto w-full justify-between px-1.5 py-1.5 text-left"
        menuClassName="w-full min-w-0"
        label={
          <span className="flex min-w-0 flex-1 items-center gap-2.5">
            <Avatar name={workspaceName} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-ink">
                {workspaceName}
              </span>
              <span className="block truncate text-[11px] font-normal text-muted">
                Workspace
              </span>
            </span>
          </span>
        }
        items={[
          {
            label: "Settings",
            icon: <Settings2 className="size-3.5" aria-hidden />,
            onSelect: () => router.push(hostDeskHref(hostSlug, "/settings")),
          },
          {
            label: "Guest portal",
            icon: <ArrowUpRight className="size-3.5" aria-hidden />,
            onSelect: () => router.push("/check-in"),
          },
        ]}
      />
    </div>
  );
}
