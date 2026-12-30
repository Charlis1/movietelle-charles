import { PageHeader } from "@/components/layout/page-header";
import { ReservationsView } from "@/components/reservations/reservations-view";
import { TableRowsSkeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Reservations",
};

function ReservationsFallback() {
  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy="true"
      aria-label="Loading reservations"
    >
      <PageHeader
        variant="full-bleed"
        eyebrow="Operations"
        title="Reservations"
      />
      <TableRowsSkeleton />
    </div>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: Promise<{ reservation?: string | string[] }>;
}) {
  const params = await searchParams;
  const reservation = Array.isArray(params.reservation)
    ? params.reservation[0]
    : params.reservation;
  return <ReservationsView initialReservationId={reservation} />;
}

export default function HostReservationsPage({
  searchParams,
}: {
  searchParams: Promise<{ reservation?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<ReservationsFallback />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
