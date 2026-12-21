import { MarketplaceHostsView } from "@/components/public/marketplace-hosts-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Explore hosts",
  description: "Browse independent hosts and book direct on MovieTelle.",
};

export default function ExplorePage() {
  return <MarketplaceHostsView />;
}
