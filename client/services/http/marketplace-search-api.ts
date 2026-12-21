const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export type MarketplaceSearchResult = {
  host: {
    id: string;
    slug: string;
    name: string;
    reviewCount: number;
    averageRating: number | null;
    verified: boolean;
  };
  property: {
    id: string;
    slug: string;
    name: string;
    city: string;
    province: string;
  };
  roomType: {
    id: string;
    propertyId: string;
    name: string;
    capacity: number;
    baseRate: number;
  };
  availableCount: number;
  nightlyRate: number;
  nights: number;
  total: number;
};

export async function httpSearchMarketplaceStays(query: {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  q?: string;
  maxTotal?: number | null;
}): Promise<MarketplaceSearchResult[]> {
  const params = new URLSearchParams();
  params.set("checkIn", query.checkIn);
  params.set("checkOut", query.checkOut);
  params.set("adults", String(query.adults));
  params.set("children", String(query.children));
  if (query.q?.trim()) {
    params.set("q", query.q.trim());
  }
  if (query.maxTotal != null && query.maxTotal > 0) {
    params.set("maxTotal", String(query.maxTotal));
  }
  const response = await fetch(
    `${API_BASE}/api/public/marketplace/search?${params.toString()}`,
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(
      body?.error?.message ?? "Unable to search stays across hosts.",
    );
  }
  const body = (await response.json()) as {
    results: MarketplaceSearchResult[];
  };
  return body.results ?? [];
}
