"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import { FeaturedProperties } from "@/components/public/featured-properties";
import { HostRating } from "@/components/public/host-rating";
import { HostReviewsPanel } from "@/components/public/host-reviews-panel";
import { Badge } from "@/components/ui/badge";
import { httpGetMarketplaceHost } from "@/services/http/marketplace-api";
import { buttonStyles } from "@/components/ui/button";
import { ListErrorState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { usePublicHref } from "@/hooks/use-public-href";
import { useOrganizationScope } from "@/components/providers/organization-provider";
import { organizationRequestHeaders } from "@/services/http/organization-headers";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

type TenantProfile = {
  organization: {
    id: string;
    slug: string;
    name: string;
    tagline: string;
  };
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

async function fetchTenantProfile(slug: string): Promise<TenantProfile> {
  const response = await fetch(`${API_BASE}/api/public/tenant`, {
    headers: organizationRequestHeaders(slug),
  });
  if (!response.ok) {
    throw new Error("Host not found.");
  }
  return (await response.json()) as TenantProfile;
}

export function HostStorefront({ slug: slugProp }: { slug?: string }) {
  const { hostSlug: scopeSlug } = useOrganizationScope();
  const slug = slugProp ?? scopeSlug ?? "";
  const publicHref = usePublicHref();
  const query = useQuery({
    queryKey: ["tenant-profile", slug],
    enabled: slug.length > 0,
    queryFn: () => fetchTenantProfile(slug),
  });
  const marketplaceQuery = useQuery({
    queryKey: ["marketplace-host", slug],
    queryFn: () => httpGetMarketplaceHost(slug),
    enabled: query.isSuccess,
  });

  if (!slug || query.isLoading) {
    return (
      <PublicContainer padding={false} className="py-16">
        <Skeleton className="h-40 w-full max-w-3xl rounded-card" />
      </PublicContainer>
    );
  }

  if (query.isError || !query.data) {
    return (
      <PublicContainer padding={false} className="py-16">
        <ListErrorState
          title="Host not found"
          error={query.error}
          fallbackDescription="This marketplace listing may have been removed or the slug is incorrect."
          onRetry={() => void query.refetch()}
        />
      </PublicContainer>
    );
  }

  const { organization } = query.data;
  const marketplaceHost = marketplaceQuery.data;

  return (
    <>
      <section className="border-b border-line bg-surface/70">
        <PublicContainer padding={false} className="py-14">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">
            Host on MovieTelle
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-4xl">
            {organization.name}
          </h1>
          {marketplaceHost ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {marketplaceHost.verified ? (
                <Badge tone="success">Verified host</Badge>
              ) : null}
              <HostRating
                averageRating={marketplaceHost.averageRating}
                reviewCount={marketplaceHost.reviewCount}
              />
            </div>
          ) : null}
          {organization.tagline ? (
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
              {organization.tagline}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={publicHref("/search")}
              className={buttonStyles({ size: "sm" })}
            >
              Check availability
            </Link>
            <Link
              href={publicHref("/properties")}
              className={buttonStyles({ variant: "secondary", size: "sm" })}
            >
              All properties
            </Link>
            <Link
              href="/explore"
              className={buttonStyles({ variant: "ghost", size: "sm" })}
            >
              Back to marketplace
            </Link>
          </div>
          <HostReviewsPanel slug={slug} />
        </PublicContainer>
      </section>
      <FeaturedProperties />
    </>
  );
}
