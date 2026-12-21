"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import { buttonStyles } from "@/components/ui/button";
import { ListErrorState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/format";
import {
  httpListMarketplaceHosts,
  type MarketplaceHost,
} from "@/services/http/marketplace-api";
import { useQuery } from "@tanstack/react-query";
import { HostRating } from "@/components/public/host-rating";
import { MarketplaceExploreSearch } from "@/components/public/marketplace-explore-search";
import { Badge } from "@/components/ui/badge";
import { Building2, MapPin } from "lucide-react";
import Link from "next/link";

function HostCard({ host }: { host: MarketplaceHost }) {
  return (
    <article className="flex flex-col rounded-card border border-line bg-surface p-6 shadow-subtle">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.16em] text-primary uppercase">
            Host
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-[-0.02em] text-ink">
            {host.name}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p className="font-mono text-xs text-muted">@{host.slug}</p>
            {host.verified ? (
              <Badge tone="success" className="text-[10px]">
                Verified host
              </Badge>
            ) : null}
          </div>
          <HostRating
            averageRating={host.averageRating}
            reviewCount={host.reviewCount}
            className="mt-2"
          />
        </div>
        <Building2 className="size-5 shrink-0 text-muted" aria-hidden />
      </div>
      {host.tagline ? (
        <p className="mt-3 text-sm leading-6 text-muted">{host.tagline}</p>
      ) : null}
      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs text-muted">
        <div>
          <dt className="tracking-[0.12em] uppercase">Stays</dt>
          <dd className="mt-0.5 text-sm font-semibold text-ink">
            {host.propertyCount}{" "}
            {host.propertyCount === 1 ? "property" : "properties"}
          </dd>
        </div>
        <div>
          <dt className="tracking-[0.12em] uppercase">From</dt>
          <dd className="mt-0.5 text-sm font-semibold text-ink">
            {host.startingRate != null && host.startingRate > 0
              ? formatCurrency(host.startingRate)
              : "—"}
          </dd>
        </div>
      </dl>
      <Link
        href={`/hosts/${host.slug}`}
        className={`${buttonStyles({ className: "mt-6 w-full" })}`}
      >
        View host stays
      </Link>
    </article>
  );
}

export function MarketplaceHostsView() {
  const query = useQuery({
    queryKey: ["marketplace-hosts"],
    queryFn: httpListMarketplaceHosts,
  });

  return (
    <PublicContainer padding={false} className="py-16">
      <div className="max-w-2xl">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">
          Marketplace
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
          Book stays from independent hosts
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Each host runs their own catalog, rates, and guest policies. Pick a
          host to browse only their properties.
        </p>
        <Link
          href="/become-a-host"
          className={`${buttonStyles({ variant: "secondary" })} mt-6 inline-flex`}
        >
          List your properties
        </Link>
      </div>

      <div className="mt-10">
        <MarketplaceExploreSearch />
      </div>

      {query.isLoading ? (
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-56 w-full rounded-card" />
          ))}
        </div>
      ) : null}

      {query.isError ? (
        <ListErrorState
          className="mt-10"
          title="Could not load hosts"
          error={query.error}
          fallbackDescription="Check that the API is running and try again."
          onRetry={() => void query.refetch()}
        />
      ) : null}

      {query.isSuccess ? (
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {query.data.map((host) => (
            <HostCard key={host.id} host={host} />
          ))}
        </div>
      ) : null}

      {query.isSuccess && query.data.length === 0 ? (
        <p className="mt-10 flex items-center gap-2 text-sm text-muted">
          <MapPin className="size-4" aria-hidden />
          No hosts are listed yet.{" "}
          <Link href="/become-a-host" className="text-primary hover:underline">
            List your properties
          </Link>{" "}
          to appear here.
        </p>
      ) : null}
    </PublicContainer>
  );
}
