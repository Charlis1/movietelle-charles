import {
  httpGetPlatformOverview,
  httpGetPlatformSession,
  httpListMarketplaceListingReviews,
  httpListMarketplacePropertyListingReviews,
  httpReviewMarketplaceListing,
  httpReviewMarketplacePropertyListing,
  type MarketplaceListingReview,
  type MarketplacePropertyListingReview,
  type PlatformHostDirectoryItem,
  type PlatformOverview,
  type PlatformOverviewMetrics,
} from "@/services/repositories/platform-marketplace-api";

export type {
  MarketplaceListingReview,
  MarketplacePropertyListingReview,
  PlatformHostDirectoryItem,
  PlatformOverview,
  PlatformOverviewMetrics,
};

export function fetchPlatformOverview(): Promise<PlatformOverview> {
  return httpGetPlatformOverview();
}

export function fetchPlatformSession() {
  return httpGetPlatformSession();
}

export function listMarketplaceListingReviews(
  tab: Parameters<typeof httpListMarketplaceListingReviews>[0],
): Promise<MarketplaceListingReview[]> {
  return httpListMarketplaceListingReviews(tab);
}

export function listMarketplacePropertyListingReviews(
  tab: Parameters<typeof httpListMarketplacePropertyListingReviews>[0],
): Promise<MarketplacePropertyListingReview[]> {
  return httpListMarketplacePropertyListingReviews(tab);
}

export function reviewMarketplaceListing(
  id: string,
  input: Parameters<typeof httpReviewMarketplaceListing>[1],
) {
  return httpReviewMarketplaceListing(id, input);
}

export function reviewMarketplacePropertyListing(
  id: string,
  input: Parameters<typeof httpReviewMarketplacePropertyListing>[1],
) {
  return httpReviewMarketplacePropertyListing(id, input);
}
