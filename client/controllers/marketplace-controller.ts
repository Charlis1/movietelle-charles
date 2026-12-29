import {
  httpGetHostReviews,
  httpGetMarketplaceHost,
  httpListMarketplaceHosts,
  type HostReviewSummary,
  type MarketplaceHost,
} from "@/services/repositories/marketplace-api";
import {
  httpSearchMarketplaceStays,
  type MarketplaceSearchResult,
} from "@/services/repositories/marketplace-search-api";
import {
  httpFetchTenantProfile,
  type TenantProfile,
} from "@/services/repositories/public-catalog-api";

export type {
  HostReviewSummary,
  MarketplaceHost,
  MarketplaceSearchResult,
  TenantProfile,
};

export function listMarketplaceHosts(): Promise<MarketplaceHost[]> {
  return httpListMarketplaceHosts();
}

export function getMarketplaceHost(
  slug: string,
): Promise<MarketplaceHost | null> {
  return httpGetMarketplaceHost(slug);
}

export function searchMarketplaceStays(
  input: Parameters<typeof httpSearchMarketplaceStays>[0],
): Promise<MarketplaceSearchResult[]> {
  return httpSearchMarketplaceStays(input);
}

export function getHostReviews(slug: string): Promise<HostReviewSummary> {
  return httpGetHostReviews(slug);
}

export function fetchTenantProfile(slug: string): Promise<TenantProfile> {
  return httpFetchTenantProfile(slug);
}
