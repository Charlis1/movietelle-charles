import {
  httpGetMarketplaceHost,
  httpListMarketplaceHosts,
  type MarketplaceHost,
} from "@/services/repositories/marketplace-api";
import {
  httpSearchMarketplaceStays,
  type MarketplaceSearchResult,
} from "@/services/repositories/marketplace-search-api";
import { organizationRequestHeaders } from "@/services/repositories/organization-headers";

export type { MarketplaceHost, MarketplaceSearchResult };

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

export type TenantProfile = {
  organization: {
    id: string;
    slug: string;
    name: string;
    tagline: string;
  };
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export async function fetchTenantProfile(slug: string): Promise<TenantProfile> {
  const response = await fetch(`${API_BASE}/api/public/tenant`, {
    headers: organizationRequestHeaders(slug),
  });
  if (!response.ok) {
    throw new Error("Host not found.");
  }
  return (await response.json()) as TenantProfile;
}
