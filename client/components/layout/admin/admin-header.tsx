"use client";

import { StaffAuthActions } from "@/components/auth/staff-auth-actions";
import { HeaderSearch } from "@/components/layout/header-search";
import { adminNavSectionsForBase } from "@/components/layout/nav-config";
import { useAppData } from "@/components/providers/app-data-provider";
import { useOrganizationScope } from "@/components/providers/organization-provider";
import { hostDeskBaseFromSlug, hostDeskHref } from "@/lib/host-desk-path";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown";
import { Bell, Menu } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { Suspense } from "react";

function Breadcrumb() {
  const pathname = usePathname();
  const { hostSlug } = useOrganizationScope();
  const navSection =
    adminNavSectionsForBase(hostDeskBaseFromSlug(hostSlug))
      .flatMap((group) => group.items)
      .find((item) => pathname.startsWith(item.href))?.label ?? "Overview";

  return (
    <div className="min-w-0">
      <p className="text-[11px] text-muted">Staff workspace</p>
      <p className="truncate text-sm font-medium text-ink">{navSection}</p>
    </div>
  );
}

function Notifications() {
  const router = useRouter();
  const { hostSlug } = useOrganizationScope();
  const { data } = useAppData();
  const dashboardHref = hostDeskHref(hostSlug, "/dashboard");
  const recent = data.activities.slice(0, 3);

  return (
    <DropdownMenu
      ariaLabel="Recent activity"
      variant="ghost"
      size="icon"
      icon={<Bell className="size-4 text-muted" aria-hidden />}
      items={
        recent.length > 0
          ? [
              ...recent.map((activity) => ({
                label: activity.title,
                onSelect: () =>
                  router.push(
                    activity.reservationId
                      ? hostDeskHref(
                          hostSlug,
                          `/reservations?reservation=${activity.reservationId}`,
                        )
                      : dashboardHref,
                  ),
              })),
              {
                label: "View all activity",
                onSelect: () => router.push(dashboardHref),
              },
            ]
          : [
              {
                label: "No recent activity",
                disabled: true,
                onSelect: () => {},
              },
            ]
      }
    />
  );
}

export function AdminHeader({
  onOpenNavigation,
}: {
  onOpenNavigation: () => void;
}) {
  const router = useRouter();
  const { hostSlug } = useOrganizationScope();
  const checkInHref = hostDeskHref(hostSlug, "/admin/check-in");

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface/92 px-4 backdrop-blur sm:px-6 lg:px-8">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Open navigation"
        onClick={onOpenNavigation}
        className="lg:hidden"
      >
        <Menu className="size-5" aria-hidden />
      </Button>
      <Suspense
        fallback={
          <div className="min-w-0">
            <p className="text-[11px] text-muted">Staff workspace</p>
            <p className="text-sm font-medium text-ink">Loading…</p>
          </div>
        }
      >
        <Breadcrumb />
      </Suspense>
      <div className="ml-auto flex items-center gap-2">
        <Suspense fallback={null}>
          <HeaderSearch />
        </Suspense>
        <StaffAuthActions />
        <Suspense fallback={null}>
          <Notifications />
        </Suspense>
        <Button
          size="sm"
          variant="primary"
          onClick={() => router.push(checkInHref)}
          className="hidden sm:inline-flex"
        >
          Open check-in desk
        </Button>
      </div>
    </header>
  );
}
