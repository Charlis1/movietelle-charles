"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import {
  PublicActionLink,
  PublicPageHeading,
} from "@/components/layout/public/public-page-heading";
import { FeaturedProperties } from "@/components/public/featured-properties";
import { HostRating } from "@/components/public/host-rating";
import { HostReviewsPanel } from "@/components/public/host-reviews-panel";
import { Badge } from "@/components/ui/badge";
import {
  fetchTenantProfile,
  getMarketplaceHost,
} from "@/controllers/marketplace-controller";
import { ListErrorState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { usePublicHref } from "@/hooks/use-public-href";
import { useOrganizationScope } from "@/components/providers/organization-provider";
import { useQuery } from "@tanstack/react-query";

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
    queryFn: () => getMarketplaceHost(slug),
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
      <PublicContainer>
        <PublicPageHeading
          breadcrumbs={[
            { label: "Marketplace", href: "/explore" },
            { label: organization.name },
          ]}
          title={organization.name}
          description={organization.tagline || undefined}
          backHref="/explore"
          backLabel="Back to marketplace"
          actions={
            <PublicActionLink
              href={publicHref("/properties")}
              label="All properties"
            />
          }
        />

        {marketplaceHost ? (
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            {marketplaceHost.verified ? (
              <Badge tone="success">Verified host</Badge>
            ) : null}
            <HostRating
              averageRating={marketplaceHost.averageRating}
              reviewCount={marketplaceHost.reviewCount}
            />
          </div>
        ) : null}

        <HostReviewsPanel slug={slug} />
      </PublicContainer>
      <FeaturedProperties />
    </>
  );
}
