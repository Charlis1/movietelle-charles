"use client";

import { StaffAuthActions } from "@/components/auth/staff-auth-actions";
import { HeaderSearch } from "@/components/layout/header-search";
import { adminNavSections } from "@/components/layout/nav-config";
import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown";
import { Bell, Menu } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { Suspense } from "react";

function Breadcrumb() {
  const pathname = usePathname();
  const navSection =
    adminNavSections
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
  const { data } = useAppData();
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
                      ? `/reservations?reservation=${activity.reservationId}`
                      : "/dashboard",
                  ),
              })),
              {
                label: "View all activity",
                onSelect: () => router.push("/dashboard"),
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
        <HeaderSearch />
        <StaffAuthActions />
        <Notifications />
        <Button
          size="sm"
          variant="primary"
          onClick={() => router.push("/admin/check-in")}
          className="hidden sm:inline-flex"
        >
          Open check-in desk
        </Button>
      </div>
    </header>
  );
}
