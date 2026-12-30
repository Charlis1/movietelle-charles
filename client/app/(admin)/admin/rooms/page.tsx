import { RoomsViewFromLocation } from "@/components/rooms/rooms-view";
import { PageSkeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Rooms",
};

export default function HostRoomsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RoomsViewFromLocation />
    </Suspense>
  );
}
