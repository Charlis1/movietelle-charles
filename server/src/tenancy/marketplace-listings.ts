import { pool } from "../db.js";
import { asRecord } from "../lib/unknown.js";
import {
  listingStatusFromPayload,
  propertyListingStatusFromPayload,
  type ListingStatus,
  type PropertyListingStatus,
} from "./listing-status.js";
import { assessPropertyPublicationReadiness } from "./property-publication-readiness.js";

export type OrganizationListingView = {
  organizationId: string;
  slug: string;
  name: string;
  tagline: string;
  listingStatus: ListingStatus;
  submittedAt: string | null;
};

export async function listOrganizationListings(
  statusFilter: ListingStatus,
): Promise<OrganizationListingView[]> {
  const result = await pool.query<{
    id: string;
    slug: string;
    payload: Record<string, unknown>;
    created_hint: string | null;
  }>(
    `SELECT o.id, o.slug, o.payload, m.created_at::text AS created_hint
     FROM organizations o
     LEFT JOIN LATERAL (
       SELECT MIN(created_at) AS created_at
       FROM organization_members
       WHERE organization_id = o.id
     ) m ON true
     WHERE o.payload->>'listingStatus' = $1
     ORDER BY m.created_at NULLS LAST, o.slug`,
    [statusFilter],
  );

  return result.rows.map((row) => {
    const payload = asRecord(row.payload);
    return {
      organizationId: row.id,
      slug: row.slug,
      name:
        typeof payload.name === "string" && payload.name.trim()
          ? payload.name.trim()
          : row.slug,
      tagline:
        typeof payload.tagline === "string" ? payload.tagline.trim() : "",
      listingStatus: listingStatusFromPayload(payload),
      submittedAt: row.created_hint,
    };
  });
}

export async function updateOrganizationListingStatus(input: {
  organizationId: string;
  listingStatus: ListingStatus;
  reviewNote: string;
}): Promise<{ slug: string; listingStatus: ListingStatus } | null> {
  const patch = {
    listingStatus: input.listingStatus,
    listed: input.listingStatus === "approved",
    listingReviewNote:
      input.listingStatus === "rejected" ? input.reviewNote : "",
  };
  const updated = await pool.query<{ slug: string; payload: unknown }>(
    `UPDATE organizations
     SET payload = payload || $2::jsonb
     WHERE id = $1
     RETURNING slug, payload`,
    [input.organizationId, JSON.stringify(patch)],
  );
  const row = updated.rows[0];
  if (!row) {
    return null;
  }
  return {
    slug: row.slug,
    listingStatus: listingStatusFromPayload(asRecord(row.payload)),
  };
}

export async function listPropertyListings(statusFilter: ListingStatus) {
  const result = await pool.query<{
    property_id: string;
    property_payload: Record<string, unknown>;
    organization_id: string;
    org_slug: string;
    org_payload: Record<string, unknown>;
    submitted_at: string | null;
  }>(
    `SELECT p.id AS property_id,
            p.payload AS property_payload,
            o.id AS organization_id,
            o.slug AS org_slug,
            o.payload AS org_payload,
            p.payload->>'listingSubmittedAt' AS submitted_at
     FROM properties p
     JOIN organizations o ON o.id = p.organization_id
     WHERE p.payload->>'listingStatus' = $1
     ORDER BY p.payload->>'listingSubmittedAt' NULLS LAST, p.id`,
    [statusFilter],
  );

  return Promise.all(
    result.rows.map(async (row) => {
      const propertyPayload = asRecord(row.property_payload);
      const orgPayload = asRecord(row.org_payload);
      const propertyId = row.property_id;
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
      const readiness = assessPropertyPublicationReadiness({
        property: { ...propertyPayload, id: propertyId },
        roomTypes: roomTypes.rows.map((entry) => ({
          ...entry.payload,
          id: entry.id,
          propertyId,
        })),
        rooms: rooms.rows.map((entry) => ({
          ...entry.payload,
          id: entry.id,
          propertyId,
        })),
      });
      const reviewNote =
        typeof propertyPayload.listingReviewNote === "string"
          ? propertyPayload.listingReviewNote.trim()
          : "";
      return {
        propertyId,
        organizationId: row.organization_id,
        hostSlug: row.org_slug,
        hostName:
          typeof orgPayload.name === "string" && orgPayload.name.trim()
            ? orgPayload.name.trim()
            : row.org_slug,
        propertyName:
          typeof propertyPayload.name === "string" &&
          propertyPayload.name.trim()
            ? propertyPayload.name.trim()
            : propertyId,
        city:
          typeof propertyPayload.city === "string"
            ? propertyPayload.city.trim()
            : "",
        listingStatus: propertyListingStatusFromPayload(propertyPayload),
        listingReviewNote: reviewNote || null,
        submittedAt: row.submitted_at,
        readiness,
        inventory: {
          roomTypeCount: roomTypes.rowCount ?? 0,
          roomCount: rooms.rowCount ?? 0,
        },
      };
    }),
  );
}

export async function updatePropertyListingStatus(input: {
  propertyId: string;
  listingStatus: ListingStatus;
  reviewNote: string;
}): Promise<{ listingStatus: PropertyListingStatus } | null> {
  const patch = {
    listingStatus: input.listingStatus,
    listed: input.listingStatus === "approved",
    listingReviewNote:
      input.listingStatus === "rejected" ? input.reviewNote : "",
  };
  const updated = await pool.query<{ payload: unknown }>(
    `UPDATE properties
     SET payload = payload || $2::jsonb
     WHERE id = $1
       AND payload->>'listingStatus' = 'pending'
     RETURNING payload`,
    [input.propertyId, JSON.stringify(patch)],
  );
  const row = updated.rows[0];
  if (!row) {
    return null;
  }
  return {
    listingStatus: propertyListingStatusFromPayload(asRecord(row.payload)),
  };
}
