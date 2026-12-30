import { throwApiError } from "@/lib/api-error";
import { adminApiFetch } from "@/services/repositories/admin-fetch";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export type MarketplaceListingReview = {
  organizationId: string;
  slug: string;
  name: string;
  tagline: string;
  listingStatus: "pending" | "approved" | "rejected";
  submittedAt: string | null;
};

export type PlatformHostDirectoryItem = {
  organizationId: string;
  slug: string;
  name: string;
  tagline: string;
  listingStatus: "pending" | "approved" | "rejected";
  propertyCount: number;
  livePropertyCount: number;
  pendingPropertyCount: number;
  roomCount: number;
  reservationCount: number;
  collectedRevenue: number;
  createdAt: string;
};

export type PlatformOverviewMetrics = {
  totalHosts: number;
  approvedHosts: number;
  pendingHosts: number;
  liveProperties: number;
  pendingProperties: number;
  totalRooms: number;
  totalReservations: number;
  totalRevenue: number;
};

export type PlatformOverview = {
  metrics: PlatformOverviewMetrics;
  hosts: PlatformHostDirectoryItem[];
};

export async function httpGetPlatformOverview(): Promise<PlatformOverview> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/marketplace/overview`,
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to load platform overview.");
  }
  return (await response.json()) as PlatformOverview;
}

export async function httpGetPlatformSession(): Promise<{
  platformAdmin: boolean;
}> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/marketplace/session`,
  );
  if (!response.ok) {
    return { platformAdmin: false };
  }
  return (await response.json()) as { platformAdmin: boolean };
}

export async function httpListMarketplaceListingReviews(
  status: "pending" | "approved" | "rejected" = "pending",
): Promise<MarketplaceListingReview[]> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/marketplace/listings?status=${encodeURIComponent(status)}`,
  );
  if (!response.ok) {
    await throwApiError(
      response,
      "Unable to load marketplace listing reviews.",
    );
  }
  const body = (await response.json()) as {
    listings: MarketplaceListingReview[];
  };
  return body.listings ?? [];
}

export type MarketplacePropertyListingReview = {
  propertyId: string;
  organizationId: string;
  hostSlug: string;
  hostName: string;
  propertyName: string;
  city: string;
  listingStatus: "pending" | "approved" | "rejected" | "draft";
  listingReviewNote: string | null;
  submittedAt: string | null;
  readiness: { ready: boolean; issues: string[] };
  inventory: { roomTypeCount: number; roomCount: number };
};

export async function httpListMarketplacePropertyListingReviews(
  status: "pending" | "approved" | "rejected" = "pending",
): Promise<MarketplacePropertyListingReview[]> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/marketplace/property-listings?status=${encodeURIComponent(status)}`,
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to load property listing reviews.");
  }
  const body = (await response.json()) as {
    listings: MarketplacePropertyListingReview[];
  };
  return body.listings ?? [];
}

export async function httpReviewMarketplacePropertyListing(
  propertyId: string,
  input: {
    listingStatus: "approved" | "rejected" | "pending";
    listingReviewNote?: string;
  },
): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/marketplace/property-listings/${encodeURIComponent(propertyId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to update property listing review.");
  }
}

export async function httpReviewMarketplaceListing(
  organizationId: string,
  input: {
    listingStatus: "approved" | "rejected" | "pending";
    listingReviewNote?: string;
  },
): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/marketplace/listings/${encodeURIComponent(organizationId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to update listing review.");
  }
}
