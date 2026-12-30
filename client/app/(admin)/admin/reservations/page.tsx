import { ReservationsView } from "@/components/reservations/reservations-view";
import { PageSkeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Reservations",
};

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
    <Suspense fallback={<PageSkeleton />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
