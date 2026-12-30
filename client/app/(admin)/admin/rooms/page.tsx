import { PageHeader } from "@/components/layout/page-header";
import { RoomsViewFromLocation } from "@/components/rooms/rooms-view";
import { TableRowsSkeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Rooms",
};

function RoomsFallback() {
  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy="true"
      aria-label="Loading rooms"
    >
      <PageHeader variant="full-bleed" eyebrow="Inventory" title="Rooms" />
      <TableRowsSkeleton />
    </div>
  );
}

export default function HostRoomsPage() {
  return (
    <Suspense fallback={<RoomsFallback />}>
      <RoomsViewFromLocation />
    </Suspense>
  );
}
