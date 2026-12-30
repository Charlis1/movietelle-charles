"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import {
  listMarketplaceHosts,
  type MarketplaceHost,
} from "@/controllers/marketplace-controller";
import {
  PublicActionLink,
  PublicPageHeading,
} from "@/components/layout/public/public-page-heading";
import { buttonStyles } from "@/components/ui/button";
import { EmptyState, ListErrorState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/format";
import { useQuery } from "@tanstack/react-query";
import { HostRating } from "@/components/public/host-rating";
import { Badge } from "@/components/ui/badge";
import { CustomSelect } from "@/components/ui/custom-select";
import { Input } from "@/components/ui/input";
import { Building2, MapPin, Search, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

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
  const [searchQuery, setSearchQuery] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState("all");
  const [sort, setSort] = useState("recommended");
  const query = useQuery({
    queryKey: ["marketplace-hosts"],
    queryFn: listMarketplaceHosts,
  });

  const filteredHosts = useMemo(() => {
    if (!query.data) return [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = query.data.filter((host) => {
      if (verifiedFilter === "verified" && !host.verified) {
        return false;
      }
      if (q) {
        const matches =
          host.name.toLowerCase().includes(q) ||
          host.slug.toLowerCase().includes(q) ||
          (host.tagline?.toLowerCase().includes(q) ?? false);
        if (!matches) return false;
      }
      return true;
    });
    if (sort === "properties") {
      return filtered.toSorted((a, b) => b.propertyCount - a.propertyCount);
    }
    if (sort === "rating") {
      return filtered.toSorted(
        (a, b) => (b.averageRating ?? 0) - (a.averageRating ?? 0),
      );
    }
    if (sort === "name") {
      return filtered.toSorted((a, b) => a.name.localeCompare(b.name));
    }
    return filtered;
  }, [query.data, searchQuery, sort, verifiedFilter]);

  const hasActiveFilters =
    verifiedFilter !== "all" || searchQuery.trim().length > 0;

  return (
    <PublicContainer>
      <PublicPageHeading
        eyebrow="Marketplace"
        title="Book stays from independent hosts"
        description="Browse independent hosts, compare portfolios, and book direct."
        actions={
          <PublicActionLink
            href="/explore/search"
            label="Stays across all hosts"
          />
        }
      />

      {query.isSuccess ? (
        <>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-md">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-mt-muted"
                aria-hidden
              />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search hosts by name or @handle…"
                aria-label="Search hosts"
                className="h-[42px] rounded-[10px] border-mt-line bg-mt-surface pr-9 pl-10 text-[13.5px]"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-mt-muted transition-colors hover:bg-mt-bg-alt hover:text-mt-ink"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
              <div className="sm:w-44">
                <CustomSelect
                  value={verifiedFilter}
                  onChange={setVerifiedFilter}
                  ariaLabel="Filter hosts"
                  options={[
                    { value: "all", label: "All hosts" },
                    { value: "verified", label: "Verified only" },
                  ]}
                />
              </div>
              <div className="sm:w-44">
                <CustomSelect
                  value={sort}
                  onChange={setSort}
                  ariaLabel="Sort hosts"
                  options={[
                    { value: "recommended", label: "Recommended" },
                    { value: "properties", label: "Most properties" },
                    { value: "rating", label: "Highest rated" },
                    { value: "name", label: "Name A–Z" },
                  ]}
                />
              </div>
            </div>
          </div>

          <p className="mt-4 flex items-center gap-1.5 text-xs text-mt-muted">
            <Building2 className="size-3.5" aria-hidden />
            {filteredHosts.length}{" "}
            {filteredHosts.length === 1 ? "host" : "hosts"}
          </p>
        </>
      ) : null}

      {query.isLoading ? (
        <div
          className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3"
          aria-busy="true"
          aria-label="Loading hosts"
        >
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="space-y-3 rounded-card border border-mt-line bg-mt-surface p-5"
            >
              <Skeleton as="div" className="w-fit text-base font-semibold">
                Host Workspace Name
              </Skeleton>
              <Skeleton as="div" className="w-fit text-xs">
                Short stay suites in Metro Manila
              </Skeleton>
              <Skeleton as="div" className="w-fit text-xs">
                4 properties · 12 rooms
              </Skeleton>
            </div>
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

      {query.isSuccess && filteredHosts.length > 0 ? (
        <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredHosts.map((host) => (
            <HostCard key={host.id} host={host} />
          ))}
        </div>
      ) : null}

      {query.isSuccess &&
      query.data.length > 0 &&
      filteredHosts.length === 0 ? (
        <div className="mt-8 rounded-[14px] border border-mt-line bg-mt-surface">
          <EmptyState
            icon={<Search className="size-4 text-mt-muted" aria-hidden />}
            title="No hosts match your filter"
            description="Try a different host name or clear your filters."
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setVerifiedFilter("all");
                  }}
                  className={buttonStyles({ variant: "secondary", size: "sm" })}
                >
                  Clear filters
                </button>
              ) : undefined
            }
          />
        </div>
      ) : null}

      {query.isSuccess && query.data.length === 0 ? (
        <div className="mt-8 rounded-[14px] border border-mt-line bg-mt-surface">
          <EmptyState
            icon={<MapPin className="size-4 text-mt-muted" aria-hidden />}
            title="No hosts listed yet"
            description="Approved property managers will appear here once they publish their storefronts."
            action={
              <Link
                href="/auth/sign-up"
                className={buttonStyles({ variant: "secondary" })}
              >
                List your properties
              </Link>
            }
          />
        </div>
      ) : null}
    </PublicContainer>
  );
}
