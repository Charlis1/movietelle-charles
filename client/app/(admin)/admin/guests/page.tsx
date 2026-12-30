import { GuestsView } from "@/components/guests/guests-view";
import { PageHeader } from "@/components/layout/page-header";
import { TableRowsSkeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Guests",
};

function GuestsFallback() {
  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy="true"
      aria-label="Loading guests"
    >
      <PageHeader variant="full-bleed" eyebrow="Directory" title="Guests" />
      <TableRowsSkeleton />
    </div>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: Promise<{ guest?: string | string[] }>;
}) {
  const params = await searchParams;
  const guest = Array.isArray(params.guest) ? params.guest[0] : params.guest;
  return <GuestsView key={guest ?? "all"} initialGuestId={guest} />;
}

export default function HostGuestsPage({
  searchParams,
}: {
  searchParams: Promise<{ guest?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<GuestsFallback />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
