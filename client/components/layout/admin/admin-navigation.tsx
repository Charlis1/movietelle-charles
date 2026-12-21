"use client";

import { adminNavSectionsForBase } from "@/components/layout/nav-config";
import { httpGetPlatformSession } from "@/services/http/platform-marketplace-api";
import { useQuery } from "@tanstack/react-query";
import { Shield } from "lucide-react";
import { useAppData } from "@/components/providers/app-data-provider";
import { useOrganizationScope } from "@/components/providers/organization-provider";
import {
  hostDeskBaseFromSlug,
  isPlatformOnlyDeskPathname,
} from "@/lib/host-desk-path";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { cn } from "@/lib/cn";
import { filterReservations } from "@/services/selectors";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";

export function AdminNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { hostSlug } = useOrganizationScope();
  const deskBase = hostDeskBaseFromSlug(hostSlug);
  const platformSession = useQuery({
    queryKey: ["platform-session"],
    queryFn: httpGetPlatformSession,
  });
  const platformOnlyDesk = isPlatformOnlyDeskPathname(pathname);
  const navSections = useMemo(() => {
    const listingsHref = deskBase
      ? `${deskBase}/platform/listings`
      : "/platform/listings";
    const platformSection = {
      label: "Platform",
      items: [
        {
          href: listingsHref,
          label: "Listing reviews",
          icon: Shield,
        },
      ],
    };
    if (platformOnlyDesk) {
      return [platformSection];
    }
    const sections = adminNavSectionsForBase(deskBase);
    if (!platformSession.data?.platformAdmin) {
      return sections;
    }
    return [...sections, platformSection];
  }, [deskBase, platformOnlyDesk, platformSession.data?.platformAdmin]);
  const { data } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const pendingCount = filterReservations(data, {
    status: "needs_attention",
    propertyId: selectedPropertyId,
  }).length;

  return (
    <nav className="flex flex-col gap-5 px-3 py-5" aria-label="Main navigation">
      {navSections.map((section) => (
        <div key={section.label}>
          <p className="mb-1.5 px-2 text-[10px] font-semibold tracking-[0.13em] text-muted/70 uppercase">
            {section.label}
          </p>
          <div className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              const showCount =
                item.href.endsWith("/admin/check-in") && pendingCount > 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-9 items-center gap-2.5 rounded-control px-2.5 text-[13px] font-medium transition-colors",
                    active
                      ? "bg-primary/8 text-primary"
                      : "text-muted hover:bg-canvas hover:text-ink",
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="flex-1">{item.label}</span>
                  {showCount ? (
                    <span
                      className="rounded-full bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning"
                      aria-label={`${pendingCount} arrivals need attention`}
                    >
                      {pendingCount}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
