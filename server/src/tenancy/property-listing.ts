import { pool } from "../db.js";
import { asRecord } from "../lib/unknown.js";
import {
  isPropertyVisibleOnMarketplace,
  isVisibleOnMarketplace,
  propertyListingStatusFromPayload,
  type PropertyListingStatus,
} from "./listing-status.js";
import { assessPropertyPublicationReadiness } from "./property-publication-readiness.js";

export type PropertyListingContext = {
  propertyId: string;
  listingStatus: PropertyListingStatus;
  marketplaceListed: boolean;
  listingReviewNote: string | null;
  hostMarketplaceListed: boolean;
  readiness: ReturnType<typeof assessPropertyPublicationReadiness>;
  inventory: { roomTypeCount: number; roomCount: number };
};

export async function loadPropertyListingContext(
  organizationId: string,
  propertyId: string,
): Promise<PropertyListingContext | null> {
  const propertyRow = await pool.query<{
    id: string;
    payload: Record<string, unknown>;
  }>(
    `SELECT id, payload FROM properties WHERE id = $1 AND organization_id = $2`,
    [propertyId, organizationId],
  );
  const property = propertyRow.rows[0];
  if (!property) {
    return null;
  }

  const orgRow = await pool.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM organizations WHERE id = $1`,
    [organizationId],
  );
  const orgPayload = asRecord(orgRow.rows[0]?.payload);

  const [roomTypes, rooms] = await Promise.all([
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      `SELECT id, payload FROM room_types WHERE property_id = $1`,
      [propertyId],
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      `SELECT id, payload FROM rooms WHERE property_id = $1`,
      [propertyId],
    ),
  ]);

  const propertyPayload = { ...property.payload, id: property.id };
  const readiness = assessPropertyPublicationReadiness({
    property: propertyPayload,
    roomTypes: roomTypes.rows.map((row) => ({
      ...row.payload,
      id: row.id,
      propertyId,
    })),
    rooms: rooms.rows.map((row) => ({
      ...row.payload,
      id: row.id,
      propertyId,
    })),
  });

  const payload = asRecord(property.payload);
  const reviewNote =
    typeof payload.listingReviewNote === "string"
      ? payload.listingReviewNote.trim()
      : "";

  return {
    propertyId: property.id,
    listingStatus: propertyListingStatusFromPayload(payload),
    marketplaceListed: isPropertyVisibleOnMarketplace(payload),
    listingReviewNote: reviewNote || null,
    hostMarketplaceListed: isVisibleOnMarketplace(orgPayload),
    readiness,
    inventory: {
      roomTypeCount: roomTypes.rowCount ?? 0,
      roomCount: rooms.rowCount ?? 0,
    },
  };
}

async function markPropertyPending(input: {
  organizationId: string;
  propertyId: string;
}): Promise<{
  listingStatus: PropertyListingStatus;
  marketplaceListed: boolean;
}> {
  const updated = await pool.query<{ payload: unknown }>(
    `UPDATE properties
     SET payload = payload || $3::jsonb
     WHERE id = $1 AND organization_id = $2
     RETURNING payload`,
    [
      input.propertyId,
      input.organizationId,
      JSON.stringify({
        listingStatus: "pending",
        listed: false,
        listingReviewNote: "",
        listingSubmittedAt: new Date().toISOString(),
      }),
    ],
  );
  const payload = asRecord(updated.rows[0]?.payload);
  return {
    listingStatus: propertyListingStatusFromPayload(payload),
    marketplaceListed: isPropertyVisibleOnMarketplace(payload),
  };
}

export type SubmitPropertyListingResult =
  | {
      kind: "submitted";
      listingStatus: PropertyListingStatus;
      marketplaceListed: boolean;
    }
  | { kind: "not_found" }
  | { kind: "host_not_approved" }
  | { kind: "not_ready"; issues: string[] }
  | { kind: "already_pending" }
  | { kind: "already_approved" }
  | { kind: "not_submittable" };

export async function submitPropertyListing(input: {
  organizationId: string;
  propertyId: string;
}): Promise<SubmitPropertyListingResult> {
  const context = await loadPropertyListingContext(
    input.organizationId,
    input.propertyId,
  );
  if (!context) {
    return { kind: "not_found" };
  }
  if (!context.hostMarketplaceListed) {
    return { kind: "host_not_approved" };
  }
  if (!context.readiness.ready) {
    return { kind: "not_ready", issues: context.readiness.issues };
  }
  if (context.listingStatus === "pending") {
    return { kind: "already_pending" };
  }
  if (context.listingStatus === "approved") {
    return { kind: "already_approved" };
  }
  if (
    context.listingStatus !== "draft" &&
    context.listingStatus !== "rejected"
  ) {
    return { kind: "not_submittable" };
  }
  const updated = await markPropertyPending(input);
  return { kind: "submitted", ...updated };
}

export type ResubmitPropertyListingResult =
  | {
      kind: "resubmitted";
      listingStatus: PropertyListingStatus;
      marketplaceListed: boolean;
    }
  | { kind: "not_found" }
  | { kind: "not_rejected" }
  | { kind: "not_ready"; issues: string[] };

export async function resubmitPropertyListing(input: {
  organizationId: string;
  propertyId: string;
}): Promise<ResubmitPropertyListingResult> {
  const context = await loadPropertyListingContext(
    input.organizationId,
    input.propertyId,
  );
  if (!context) {
    return { kind: "not_found" };
  }
  if (context.listingStatus !== "rejected") {
    return { kind: "not_rejected" };
  }
  if (!context.readiness.ready) {
    return { kind: "not_ready", issues: context.readiness.issues };
  }
  const updated = await markPropertyPending(input);
  return { kind: "resubmitted", ...updated };
}
