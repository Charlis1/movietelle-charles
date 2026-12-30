"use client";

import { HostRating } from "@/components/public/host-rating";
import { MarketplaceExploreSearch } from "@/components/public/marketplace-explore-search";
import { Badge } from "@/components/ui/badge";
import { PublicContainer } from "@/components/layout/public/public-container";
import {
  searchMarketplaceStays,
  type MarketplaceSearchResult,
} from "@/controllers/marketplace-controller";
import {
  PublicActionLink,
  PublicPageHeading,
} from "@/components/layout/public/public-page-heading";
import { buttonStyles } from "@/components/ui/button";
import { EmptyState, ListErrorState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatStayWindow } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

function bookHref(
  result: MarketplaceSearchResult,
  stay: { checkIn: string; checkOut: string; adults: number; children: number },
) {
  const query = new URLSearchParams();
  query.set("checkIn", stay.checkIn);
  query.set("checkOut", stay.checkOut);
  query.set("adults", String(stay.adults));
  query.set("children", String(stay.children));
  return `/hosts/${encodeURIComponent(result.host.slug)}/book/${encodeURIComponent(result.roomType.id)}?${query.toString()}`;
}

export function MarketplaceSearchResultsView() {
  const searchParams = useSearchParams();
  const checkIn = searchParams.get("checkIn") ?? "";
  const checkOut = searchParams.get("checkOut") ?? "";
  const adults = Math.max(
    1,
    Math.floor(Number(searchParams.get("adults") ?? 2)) || 1,
  );
  const children = Math.max(
    0,
    Math.floor(Number(searchParams.get("children") ?? 0)) || 0,
  );
  const q = searchParams.get("q") ?? "";
  const maxTotalParam = searchParams.get("maxTotal");
  const maxTotal =
    maxTotalParam != null && maxTotalParam !== ""
      ? Math.max(0, Number(maxTotalParam) || 0)
      : null;

  const ready = Boolean(checkIn && checkOut);

  const query = useQuery({
    queryKey: [
      "marketplace-search",
      checkIn,
      checkOut,
      adults,
      children,
      q,
      maxTotal,
    ],
    queryFn: () =>
      searchMarketplaceStays({
        checkIn,
        checkOut,
        adults,
        children,
        q,
        maxTotal,
      }),
    enabled: ready,
  });

  return (
    <PublicContainer>
      <PublicPageHeading
        breadcrumbs={[
          { label: "Marketplace", href: "/explore" },
          { label: "Search" },
        ]}
        eyebrow="Marketplace"
        title="Stays across all hosts"
        description="Search availability from every approved property manager on MovieTelle."
        backHref="/explore"
        backLabel="Back to marketplace"
        actions={
          <PublicActionLink href="/auth/sign-up" label="Become a host" />
        }
      />

      <div className="mt-6">
        <MarketplaceExploreSearch
          key={searchParams.toString()}
          defaultValues={{
            checkIn,
            checkOut,
            adults,
            children,
            location: q,
            maxTotal: maxTotalParam ?? "",
          }}
        />
      </div>

      {!ready ? (
        <div className="mt-8 rounded-[14px] border border-mt-line bg-mt-surface">
          <EmptyState
            icon={<Search className="size-4 text-mt-muted" aria-hidden />}
            title="Choose your stay times"
            description="Use the search bar above to pick a check-in time and duration across all hosts."
          />
        </div>
      ) : null}

      {ready && query.isPending ? (
        <div
          className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
          aria-busy="true"
          aria-label="Searching stays"
        >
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
      ) : null}

      {ready && query.isError ? (
        <div className="mt-8">
          <ListErrorState
            title="Search failed"
            error={query.error}
            fallbackDescription="Check that the API is running and try again."
            onRetry={() => void query.refetch()}
          />
        </div>
      ) : null}

      {ready && query.isSuccess && query.data.length === 0 ? (
        <div className="mt-8 rounded-[14px] border border-mt-line bg-mt-surface">
          <EmptyState
            icon={<Search className="size-4 text-mt-muted" aria-hidden />}
            title="No matching stays"
            description="Try different dates, guest counts, or a broader location."
          />
        </div>
      ) : null}

      {ready && query.isSuccess && query.data.length > 0 ? (
        <ul className="mt-8 flex flex-col gap-4">
          {query.data.map((result) => (
            <li
              key={`${result.host.id}-${result.roomType.id}-${result.property.id}`}
              className="rounded-card border border-line bg-surface p-5 shadow-subtle"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/hosts/${encodeURIComponent(result.host.slug)}`}
                      className="text-[10px] font-semibold tracking-[0.16em] text-primary uppercase hover:underline"
                    >
                      {result.host.name}
                    </Link>
                    {result.host.verified ? (
                      <Badge tone="success" className="text-[10px]">
                        Verified host
                      </Badge>
                    ) : null}
                  </div>
                  <HostRating
                    averageRating={result.host.averageRating}
                    reviewCount={result.host.reviewCount}
                    className="mt-1"
                  />
                  <h2 className="mt-1 text-lg font-semibold text-ink">
                    {result.roomType.name}
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    {result.property.name}
                    {result.property.city ? ` · ${result.property.city}` : null}
                  </p>
                  <p className="mt-2 text-xs text-muted">
                    {formatStayWindow(checkIn, checkOut)} ·{" "}
                    {result.availableCount}{" "}
                    {result.availableCount === 1 ? "room" : "rooms"} left
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold text-ink">
                    {formatCurrency(result.total)}
                  </p>
                  <p className="text-xs text-muted">
                    {formatCurrency(result.hourlyRate)} / hour · {result.hours}{" "}
                    {result.hours === 1 ? "hour" : "hours"}
                  </p>
                  <Link
                    href={bookHref(result, {
                      checkIn,
                      checkOut,
                      adults,
                      children,
                    })}
                    className={buttonStyles({ className: "mt-3" })}
                  >
                    Book with host
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </PublicContainer>
  );
}
