"use client";

import { OperationsQueue } from "@/components/check-in/operations-queue";
import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { buttonStyles } from "@/components/ui/button";
import { Skeleton, TableRowsSkeleton } from "@/components/ui/skeleton";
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

  const isLoading = !ready;

  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy={isLoading || undefined}
      aria-label={isLoading ? "Loading check-in desk" : undefined}
    >
      <PageHeader
        variant="full-bleed"
        eyebrow="Operations"
        title="Check-in desk"
        actions={
          <>
            <span className="text-xs whitespace-nowrap text-muted tabular-nums">
              <Skeleton loading={isLoading}>
                {isLoading
                  ? "12 of 18"
                  : `${formatNumber(formsReceived)} of ${formatNumber(scoped.length)}`}
              </Skeleton>{" "}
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

      {isLoading ? <TableRowsSkeleton /> : <OperationsQueue />}
    </div>
  );
}
