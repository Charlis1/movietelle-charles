"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Avatar } from "@/components/ui/avatar";
import { DropdownMenu } from "@/components/ui/dropdown";
import { ArrowUpRight, ChevronDown, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";

export function AdminUserMenu() {
  const router = useRouter();
  const { data } = useAppData();
  const workspaceName = data.settings.propertyName;

  return (
    <div className="mt-2 flex items-center gap-2.5 rounded-control px-1 py-1.5">
      <Avatar name={workspaceName} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-ink">{workspaceName}</p>
        <p className="truncate text-[11px] text-muted">Workspace</p>
      </div>
      <DropdownMenu
        ariaLabel="Workspace menu"
        variant="ghost"
        size="icon"
        icon={<ChevronDown className="size-3.5 text-muted" aria-hidden />}
        items={[
          {
            label: "Settings",
            icon: <Settings2 className="size-3.5" aria-hidden />,
            onSelect: () => router.push("/settings"),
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
