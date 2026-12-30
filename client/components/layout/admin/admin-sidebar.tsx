"use client";

import { HostWorkspaceSwitcher } from "@/components/admin/host-workspace-switcher";
import { adminNavSectionsForBase } from "@/components/layout/nav-config";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { PanelLeftClose, PanelLeftOpen, Store, X } from "lucide-react";
import { Suspense, useState, type RefObject } from "react";
import { AdminNavigation } from "./admin-navigation";
import { AdminUserMenu } from "./admin-user-menu";

export function AdminSidebar({
  className,
  collapsed = false,
  onToggleCollapse,
  onClose,
  closeButtonRef,
  onNavigate,
}: {
  className?: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onClose?: () => void;
  closeButtonRef?: RefObject<HTMLButtonElement | null>;
  onNavigate?: () => void;
}) {
  const [navScrolled, setNavScrolled] = useState(false);

  return (
    <div className={cn("flex h-full flex-col bg-surface", className)}>
      <div
        className={cn(
          "relative z-10 flex h-16 shrink-0 items-center border-b border-line bg-surface transition-shadow duration-150",
          collapsed ? "justify-center px-2" : "gap-1 px-3",
          navScrolled &&
            !collapsed &&
            "shadow-[0_4px_12px_-4px_rgb(28_23_23/0.08)]",
        )}
      >
        {collapsed ? (
          <Tooltip label="Expand sidebar" side="right">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="group/expand relative flex size-9 items-center justify-center rounded-lg transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
            >
              <span className="flex size-8 items-center justify-center rounded-control bg-ink text-surface transition-opacity duration-150 group-hover/expand:opacity-0 group-focus-visible/expand:opacity-0">
                <Store className="size-4" aria-hidden />
              </span>
              <PanelLeftOpen
                className="absolute size-4 text-ink opacity-0 transition-opacity duration-150 group-hover/expand:opacity-100 group-focus-visible/expand:opacity-100"
                aria-hidden
              />
            </button>
          </Tooltip>
        ) : (
          <>
            <div className="min-w-0 flex-1">
              <Suspense fallback={null}>
                <HostWorkspaceSwitcher />
              </Suspense>
            </div>
            {onClose ? (
              <button
                ref={closeButtonRef}
                type="button"
                aria-label="Close navigation"
                onClick={onClose}
                className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : onToggleCollapse ? (
              <Tooltip label="Collapse sidebar" side="bottom">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Collapse sidebar"
                  onClick={onToggleCollapse}
                  className="size-8 shrink-0 text-muted hover:text-ink"
                >
                  <PanelLeftClose className="size-4" aria-hidden />
                </Button>
              </Tooltip>
            ) : null}
          </>
        )}
      </div>
      <div
        onScroll={(event) => setNavScrolled(event.currentTarget.scrollTop > 0)}
        className={cn(
          "min-h-0 flex-1",
          collapsed
            ? "overflow-visible"
            : "overflow-y-auto overscroll-contain scrollbar-hover",
        )}
      >
        <Suspense
          fallback={
            <nav
              className="flex flex-col gap-5 px-3 py-4"
              aria-label="Main navigation"
            >
              {adminNavSectionsForBase("/admin").map((section) => (
                <div key={section.label} className="space-y-1">
                  {!collapsed ? (
                    <p className="px-2.5 pb-1 font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                      {section.label}
                    </p>
                  ) : null}
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.href}
                        className={cn(
                          "flex items-center gap-2.5 rounded-control px-2.5 py-2 text-xs font-medium text-muted",
                          collapsed && "justify-center px-0",
                        )}
                      >
                        <Icon className="size-4 shrink-0" aria-hidden />
                        {!collapsed ? <span>{item.label}</span> : null}
                      </div>
                    );
                  })}
                </div>
              ))}
            </nav>
          }
        >
          <AdminNavigation collapsed={collapsed} onNavigate={onNavigate} />
        </Suspense>
      </div>
      <div
        className={cn(
          "mt-auto shrink-0 border-t border-line bg-surface",
          collapsed ? "flex justify-center p-2.5" : "p-3",
        )}
      >
        <AdminUserMenu collapsed={collapsed} />
      </div>
    </div>
  );
}
