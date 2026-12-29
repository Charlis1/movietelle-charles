import { throwApiError } from "@/lib/api-error";
import { adminApiFetch } from "@/services/repositories/admin-fetch";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export type HostListingStatus = "pending" | "approved" | "rejected";

export type HostListingSummary = {
  slug: string;
  name: string;
  tagline: string;
  listingStatus: HostListingStatus;
  marketplaceListed: boolean;
  listingReviewNote: string | null;
};

export async function httpResubmitHostListing(): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/organization/listing/resubmit`,
    { method: "POST" },
  );
  if (!response.ok) {
    await throwApiError(
      response,
      "Unable to resubmit your marketplace listing.",
    );
  }
}

export async function httpGetHostListingSummary(): Promise<HostListingSummary> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/organization/listing`,
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to load marketplace listing status.");
  }
  return (await response.json()) as HostListingSummary;
}
