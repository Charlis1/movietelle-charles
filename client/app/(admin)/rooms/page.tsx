import { RoomsView } from "@/components/rooms/rooms-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Rooms",
};

export default function RoomsPage() {
  return <RoomsView />;
}
