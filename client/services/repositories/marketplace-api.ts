const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export type MarketplaceHost = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  propertyCount: number;
  startingRate: number | null;
  verified: boolean;
  reviewCount: number;
  averageRating: number | null;
};

export type HostReviewSummary = {
  reviewCount: number;
  averageRating: number | null;
  reviews: Array<{
    id: string;
    guestName: string;
    rating: number;
    comment: string;
    createdAt: string;
  }>;
};

export async function httpGetHostReviews(
  slug: string,
): Promise<HostReviewSummary> {
  const response = await fetch(
    `${API_BASE}/api/public/marketplace/hosts/${encodeURIComponent(slug)}/reviews`,
  );
  if (!response.ok) {
    throw new Error("Unable to load guest reviews.");
  }
  return (await response.json()) as HostReviewSummary;
}

export async function httpGetMarketplaceHost(
  slug: string,
): Promise<MarketplaceHost | null> {
  const response = await fetch(
    `${API_BASE}/api/public/marketplace/hosts/${encodeURIComponent(slug)}`,
  );
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error("Unable to load marketplace host profile.");
  }
  const body = (await response.json()) as { host: MarketplaceHost };
  return body.host ?? null;
}

export async function httpListMarketplaceHosts(): Promise<MarketplaceHost[]> {
  const response = await fetch(`${API_BASE}/api/public/marketplace/hosts`);
  if (!response.ok) {
    throw new Error("Unable to load marketplace hosts.");
  }
  const body = (await response.json()) as { hosts: MarketplaceHost[] };
  return body.hosts;
}
