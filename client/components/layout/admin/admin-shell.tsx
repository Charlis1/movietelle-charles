"use client";

import { useState } from "react";
import { AdminLiveSync } from "@/components/providers/admin-live-sync";
import { useAppData } from "@/components/providers/app-data-provider";
import { OrganizationScopeProvider } from "@/components/providers/organization-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { parseHostSlugFromPathname } from "@/lib/host-desk-path";
import { usePathname } from "next/navigation";
import { AdminHeader } from "./admin-header";
import { AdminSidebar } from "./admin-sidebar";
import { MobileNavigation } from "./mobile-navigation";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { error, refreshSnapshotFromApi } = useAppData();
  const pathname = usePathname();
  // The shell renders above the /hosts/[slug] layout, so it must derive the
  // host scope from the pathname itself or sidebar links fall back to the
  // legacy /dashboard, /admin/check-in routes.
  const hostSlug = parseHostSlugFromPathname(pathname);
  const isOverviewRoute =
    pathname === "/dashboard" ||
    /^\/hosts\/[^/]+\/dashboard\/?$/.test(pathname ?? "");

  return (
    <OrganizationScopeProvider hostSlug={hostSlug}>
      <div className="min-h-screen">
        <AdminLiveSync />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-60 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-raised"
        >
          Skip to content
        </a>
        <aside
          className={
            sidebarOpen
              ? "fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-line transition-[width] duration-200 lg:flex lg:flex-col"
              : "fixed inset-y-0 left-0 z-30 hidden w-16 border-r border-line transition-[width] duration-200 lg:flex lg:flex-col"
          }
        >
          <AdminSidebar
            collapsed={!sidebarOpen}
            onToggleCollapse={() => setSidebarOpen((open) => !open)}
          />
        </aside>
        <MobileNavigation
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
        />
        <div
          className={
            sidebarOpen
              ? "transition-[padding] duration-200 lg:pl-60"
              : "transition-[padding] duration-200 lg:pl-16"
          }
        >
          <AdminHeader onOpenNavigation={() => setMobileOpen(true)} />
          <main
            id="main-content"
            tabIndex={-1}
            className={
              isOverviewRoute
                ? "min-h-[calc(100vh-4rem)] w-full"
                : "mx-auto w-full max-w-375 px-4 py-6 sm:px-6 lg:px-8"
            }
          >
            {error ? (
              <div className={isOverviewRoute ? "p-4 sm:px-6 lg:px-8" : "mb-6"}>
                <Alert
                  tone="danger"
                  title="Could not sync workspace data"
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void refreshSnapshotFromApi().catch(() => {})
                      }
                    >
                      Retry
                    </Button>
                  }
                >
                  {error}
                </Alert>
              </div>
            ) : null}
            {children}
          </main>
        </div>
      </div>
    </OrganizationScopeProvider>
  );
}
