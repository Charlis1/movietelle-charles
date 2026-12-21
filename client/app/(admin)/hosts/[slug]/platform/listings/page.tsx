import { PlatformListingsView } from "@/components/platform/platform-listings-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Marketplace reviews",
};

export default function HostPlatformListingsPage() {
  return <PlatformListingsView />;
}
