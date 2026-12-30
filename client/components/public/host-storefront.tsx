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
    enabled: slug.length > 0,
  });

  if (!slug || query.isLoading) {
    return (
      <PublicContainer
        padding={false}
        className="py-16"
        aria-busy="true"
        aria-label="Loading host storefront"
      >
        <div className="max-w-3xl space-y-3 rounded-card border border-mt-line bg-mt-surface p-6">
          <Skeleton as="div" className="w-fit text-xs uppercase tracking-wider">
            Verified host
          </Skeleton>
          <Skeleton
            as="div"
            className="w-fit font-heading text-2xl font-normal"
          >
            Host Storefront Name
          </Skeleton>
          <Skeleton as="div" className="block text-sm leading-relaxed">
            Loading host overview, location details, and available properties.
          </Skeleton>
        </div>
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
