import { PublicContainer } from "@/components/layout/public/public-container";
import { SearchResultsView } from "@/components/public/search-results";
import { Skeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Check availability",
  description: "Compare available room types for your stay.",
};

function SearchFallback() {
  return (
    <PublicContainer
      className="py-8 sm:py-10"
      aria-busy="true"
      aria-label="Loading availability"
    >
      <div className="space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mt-muted">
          Availability
        </p>
        <h1 className="font-heading text-2xl font-normal tracking-tight text-mt-ink sm:text-3xl">
          Check availability
        </h1>
      </div>
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="overflow-hidden rounded-[14px] border border-mt-line bg-mt-surface"
          >
            <Skeleton className="h-40 w-full rounded-none" />
            <div className="space-y-2 p-5">
              <Skeleton as="div" className="w-fit text-base font-semibold">
                Deluxe Suite Room
              </Skeleton>
              <Skeleton as="div" className="w-fit text-xs">
                Sleeps up to 2 guests · 4 hours
              </Skeleton>
              <Skeleton as="div" className="w-fit text-sm font-medium">
                ₱2,400 total
              </Skeleton>
            </div>
          </div>
        ))}
      </div>
    </PublicContainer>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<SearchFallback />}>
      <SearchResultsView />
    </Suspense>
  );
}
