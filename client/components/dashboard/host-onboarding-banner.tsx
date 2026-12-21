"use client";

import { useOrganizationScope } from "@/components/providers/organization-provider";
import { useAppData } from "@/components/providers/app-data-provider";
import { buttonStyles } from "@/components/ui/button";
import { hostDeskHref } from "@/lib/host-desk-path";
import Link from "next/link";

export function HostOnboardingBanner() {
  const { data } = useAppData();
  const { hostSlug } = useOrganizationScope();

  if (data.properties.length > 0) {
    return null;
  }

  return (
    <div className="rounded-card border border-primary/20 bg-primary/5 px-5 py-4">
      <p className="text-sm font-medium text-ink">Add your first property</p>
      <p className="mt-1 text-sm text-muted">
        Create a property and room types so guests can book from your storefront
        and the marketplace can show availability.
      </p>
      <Link
        href={hostDeskHref(hostSlug, "/admin/properties")}
        className={buttonStyles({ className: "mt-4" })}
      >
        Go to properties
      </Link>
    </div>
  );
}
