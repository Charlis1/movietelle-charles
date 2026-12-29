import { throwApiError } from "@/lib/api-error";
import { adminApiFetch } from "@/services/repositories/admin-fetch";
import type { PropertyListingStatus } from "@/types/domain";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export type PropertyPublicationSummary = {
  propertyId: string;
  listingStatus: PropertyListingStatus;
  marketplaceListed: boolean;
  listingReviewNote: string | null;
  hostMarketplaceListed: boolean;
  readiness: { ready: boolean; issues: string[] };
  inventory: { roomTypeCount: number; roomCount: number };
};

export async function httpGetPropertyPublication(
  propertyId: string,
): Promise<PropertyPublicationSummary> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/properties/${encodeURIComponent(propertyId)}/listing`,
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to load publication status.");
  }
  return (await response.json()) as PropertyPublicationSummary;
}

export async function httpSubmitPropertyPublication(
  propertyId: string,
): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/properties/${encodeURIComponent(propertyId)}/listing/submit`,
    { method: "POST" },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to submit this property for review.");
  }
}

export async function httpResubmitPropertyPublication(
  propertyId: string,
): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/properties/${encodeURIComponent(propertyId)}/listing/resubmit`,
    { method: "POST" },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to resubmit this property.");
  }
}
