"use client";

import { Brand } from "@/components/layout/brand";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { Suspense } from "react";
import { AdminNavigation } from "./admin-navigation";
import { AdminUserMenu } from "./admin-user-menu";
import { PropertySwitcher } from "./property-switcher";

export function AdminSidebar({
  className,
  onNavigate,
}: {
  className?: string;
  onNavigate?: () => void;
}) {
  return (
    <div className={cn("flex h-full flex-col bg-surface", className)}>
      <div className="flex h-16 shrink-0 items-center border-b border-line px-5">
        <Brand href="/dashboard" />
      </div>
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <Suspense
          fallback={
            <nav
              className="flex flex-col gap-5 px-3 py-5"
              aria-label="Main navigation loading"
            >
              <Skeleton className="h-80 rounded-control bg-canvas" />
            </nav>
          }
        >
          <AdminNavigation onNavigate={onNavigate} />
        </Suspense>
      </div>
      <div className="mt-auto border-t border-line p-3">
        <PropertySwitcher />
        <AdminUserMenu />
      </div>
    </div>
  );
}
