import { GuestsView } from "@/components/guests/guests-view";
import { PageSkeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Guests",
};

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
    <Suspense fallback={<PageSkeleton />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
