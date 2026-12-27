import { pool } from "../db.js";
import { asRecord } from "../lib/unknown.js";
import {
  isVisibleOnMarketplace,
  listingStatusFromPayload,
  type ListingStatus,
} from "./listing-status.js";

export type OrganizationListingView = {
  slug: string;
  name: string;
  tagline: string;
  listingStatus: ListingStatus;
  marketplaceListed: boolean;
  listingReviewNote: string | null;
};

export async function getOrganizationListing(
  organizationId: string,
): Promise<OrganizationListingView | null> {
  const row = await pool.query<{ slug: string; payload: unknown }>(
    `SELECT slug, payload FROM organizations WHERE id = $1`,
    [organizationId],
  );
  const organization = row.rows[0];
  if (!organization) {
    return null;
  }
  const payload = asRecord(organization.payload);
  const reviewNote =
    typeof payload.listingReviewNote === "string"
      ? payload.listingReviewNote.trim()
      : "";
  const tagline =
    typeof payload.tagline === "string" ? payload.tagline.trim() : "";
  return {
    slug: organization.slug,
    name:
      typeof payload.name === "string" && payload.name.trim()
        ? payload.name.trim()
        : organization.slug,
    tagline,
    listingStatus: listingStatusFromPayload(payload),
    marketplaceListed: isVisibleOnMarketplace(payload),
    listingReviewNote: reviewNote || null,
  };
}

export type ResubmitOrganizationListingResult =
  | {
      kind: "resubmitted";
      listingStatus: ListingStatus;
      marketplaceListed: boolean;
    }
  | { kind: "not_rejected" };

export async function resubmitOrganizationListing(
  organizationId: string,
): Promise<ResubmitOrganizationListingResult> {
  const row = await pool.query<{ payload: unknown }>(
    `SELECT payload FROM organizations WHERE id = $1`,
    [organizationId],
  );
  const payload = asRecord(row.rows[0]?.payload);
  if (listingStatusFromPayload(payload) !== "rejected") {
    return { kind: "not_rejected" };
  }
  const updated = await pool.query<{ payload: unknown }>(
    `UPDATE organizations
     SET payload = payload || $2::jsonb
     WHERE id = $1
     RETURNING payload`,
    [
      organizationId,
      JSON.stringify({
        listingStatus: "pending",
        listed: false,
        listingReviewNote: "",
      }),
    ],
  );
  const nextPayload = asRecord(updated.rows[0]?.payload);
  return {
    kind: "resubmitted",
    listingStatus: listingStatusFromPayload(nextPayload),
    marketplaceListed: isVisibleOnMarketplace(nextPayload),
  };
}
