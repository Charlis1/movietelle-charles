import { asRecord } from "../lib/unknown.js";
import {
  findOrganizationListingsByStatus,
  findPropertyListingsByStatus,
  updateOrganizationListingPayload,
} from "../repositories/tenancy-listings.js";
import {
  findRoomTypesByProperty,
  findRoomsByProperty,
  updateReviewedPropertyListingPayload,
} from "../repositories/tenancy-properties.js";
import {
  listingStatusFromPayload,
  propertyListingStatusFromPayload,
  type ListingStatus,
  type PropertyListingStatus,
} from "./listing-status.js";
import { assessPropertyPublicationReadiness } from "./property-publication-readiness.js";

export function parseListingStatusFilter(value: unknown): ListingStatus {
  const statusParam = String(value ?? "pending").toLowerCase();
  return statusParam === "approved" ||
    statusParam === "rejected" ||
    statusParam === "pending"
    ? statusParam
    : "pending";
}

export function parseListingReviewInput(body: Record<string, unknown>): {
  listingStatus: ListingStatus;
  reviewNote: string;
} | null {
  const nextStatus = body.listingStatus;
  if (
    nextStatus !== "approved" &&
    nextStatus !== "rejected" &&
    nextStatus !== "pending"
  ) {
    return null;
  }
  return {
    listingStatus: nextStatus,
    reviewNote:
      typeof body.listingReviewNote === "string"
        ? body.listingReviewNote.trim().slice(0, 500)
        : "",
  };
}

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
  const rows = await findOrganizationListingsByStatus(statusFilter);

  return rows.map((row) => {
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
      input.listingStatus === "approved" ? "" : input.reviewNote,
  };
  const row = await updateOrganizationListingPayload(
    input.organizationId,
    JSON.stringify(patch),
  );
  if (!row) {
    return null;
  }
  return {
    slug: row.slug,
    listingStatus: listingStatusFromPayload(asRecord(row.payload)),
  };
}

export async function listPropertyListings(statusFilter: ListingStatus) {
  const rows = await findPropertyListingsByStatus(statusFilter);

  return Promise.all(
    rows.map(async (row) => {
      const propertyPayload = asRecord(row.property_payload);
      const orgPayload = asRecord(row.org_payload);
      const propertyId = row.property_id;
      const [roomTypes, rooms] = await Promise.all([
        findRoomTypesByProperty(propertyId),
        findRoomsByProperty(propertyId),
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
          roomTypeCount: roomTypes.count,
          roomCount: rooms.count,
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
      input.listingStatus === "approved" ? "" : input.reviewNote,
  };
  const row = await updateReviewedPropertyListingPayload(
    input.propertyId,
    JSON.stringify(patch),
  );
  if (!row) {
    return null;
  }
  return {
    listingStatus: propertyListingStatusFromPayload(asRecord(row.payload)),
  };
}
