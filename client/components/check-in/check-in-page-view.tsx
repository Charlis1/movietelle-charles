"use client";

import { OperationsQueue } from "@/components/check-in/operations-queue";
import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { buttonStyles } from "@/components/ui/button";
import { WorkspaceTableSkeleton } from "@/components/ui/skeleton";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { formatNumber } from "@/lib/format";

export function CheckInPageView() {
  const { data, ready } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();

  const scoped = data.reservations.filter(
    (reservation) =>
      selectedPropertyId === "all" ||
      reservation.propertyId === selectedPropertyId,
  );
  const formsReceived = scoped.filter((item) =>
    ["submitted", "under_review", "approved"].includes(item.registrationStatus),
  ).length;

  if (!ready) {
    return <WorkspaceTableSkeleton label="Loading check-in desk" />;
  }

  return (
    <div className="flex flex-1 flex-col bg-canvas">
      <PageHeader
        variant="full-bleed"
        eyebrow="Operations"
        title="Check-in desk"
        actions={
          <>
            <span className="text-xs whitespace-nowrap text-muted tabular-nums">
              {formatNumber(formsReceived)} of {formatNumber(scoped.length)}{" "}
              forms received
            </span>
            <Link
              href="/check-in"
              className={buttonStyles({
                variant: "outline",
                size: "sm",
                className: "text-xs",
              })}
            >
              Guest portal <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </>
        }
      />

      <OperationsQueue />
    </div>
  );
}
