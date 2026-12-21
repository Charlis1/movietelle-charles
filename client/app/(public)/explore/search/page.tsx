import { MarketplaceSearchResultsView } from "@/components/public/marketplace-search-results";
import { PageSkeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Search marketplace stays",
  description: "Find available stays across MovieTelle property managers.",
};

export default function MarketplaceSearchPage() {
  return (
    <Suspense fallback={<PageSkeleton contentClassName="h-[620px]" />}>
      <MarketplaceSearchResultsView />
    </Suspense>
  );
}
