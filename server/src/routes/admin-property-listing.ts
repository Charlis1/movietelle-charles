import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import {
  isPropertyVisibleOnMarketplace,
  isVisibleOnMarketplace,
  propertyListingStatusFromPayload,
} from "../tenancy/listing-status.js";
import { requireOrganizationMembership } from "../tenancy/membership.js";
import { requireOrganization } from "../tenancy/organization.js";
import { assessPropertyPublicationReadiness } from "../tenancy/property-publication-readiness.js";
import { requireOrganizationRole } from "../tenancy/roles.js";

export const adminPropertyListingRouter = Router();

adminPropertyListingRouter.use(requireAdminAuth);
adminPropertyListingRouter.use(requireOrganization());
adminPropertyListingRouter.use(requireOrganizationMembership());

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function errorMessage(message: string) {
  return { error: { message } };
}

async function loadPropertyListingContext(
  organizationId: string,
  propertyId: string,
) {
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

adminPropertyListingRouter.get(
  "/properties/:propertyId/listing",
  asyncRoute(async (req, res) => {
    const propertyId = String(req.params.propertyId ?? "").trim();
    const context = await loadPropertyListingContext(
      req.organization!.id,
      propertyId,
    );
    if (!context) {
      return res.status(404).json(errorMessage("Property not found."));
    }
    return res.json(context);
  }),
);

adminPropertyListingRouter.post(
  "/properties/:propertyId/listing/submit",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const propertyId = String(req.params.propertyId ?? "").trim();
    const organizationId = req.organization!.id;
    const context = await loadPropertyListingContext(
      organizationId,
      propertyId,
    );
    if (!context) {
      return res.status(404).json(errorMessage("Property not found."));
    }
    if (!context.hostMarketplaceListed) {
      return res.status(409).json({
        error: {
          message:
            "Your host workspace must be approved on the marketplace before properties can be submitted.",
        },
      });
    }
    if (!context.readiness.ready) {
      return res.status(409).json({
        error: {
          message: "Complete the publication checklist before submitting.",
          issues: context.readiness.issues,
        },
      });
    }
    if (context.listingStatus === "pending") {
      return res.status(409).json({
        error: { message: "This property is already in review." },
      });
    }
    if (context.listingStatus === "approved") {
      return res.status(409).json({
        error: { message: "This property is already published." },
      });
    }
    if (
      context.listingStatus !== "draft" &&
      context.listingStatus !== "rejected"
    ) {
      return res.status(409).json({
        error: { message: "This property cannot be submitted right now." },
      });
    }

    const updated = await pool.query<{ payload: unknown }>(
      `UPDATE properties
       SET payload = payload || $3::jsonb
       WHERE id = $1 AND organization_id = $2
       RETURNING payload`,
      [
        propertyId,
        organizationId,
        JSON.stringify({
          listingStatus: "pending",
          listed: false,
          listingReviewNote: "",
          listingSubmittedAt: new Date().toISOString(),
        }),
      ],
    );
    const payload = asRecord(updated.rows[0]?.payload);
    return res.json({
      listingStatus: propertyListingStatusFromPayload(payload),
      marketplaceListed: isPropertyVisibleOnMarketplace(payload),
    });
  }),
);

adminPropertyListingRouter.post(
  "/properties/:propertyId/listing/resubmit",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const propertyId = String(req.params.propertyId ?? "").trim();
    const organizationId = req.organization!.id;
    const context = await loadPropertyListingContext(
      organizationId,
      propertyId,
    );
    if (!context) {
      return res.status(404).json(errorMessage("Property not found."));
    }
    if (context.listingStatus !== "rejected") {
      return res.status(409).json({
        error: {
          message: "Only rejected properties can be resubmitted for review.",
        },
      });
    }
    if (!context.readiness.ready) {
      return res.status(409).json({
        error: {
          message: "Fix the checklist items before resubmitting.",
          issues: context.readiness.issues,
        },
      });
    }

    const updated = await pool.query<{ payload: unknown }>(
      `UPDATE properties
       SET payload = payload || $3::jsonb
       WHERE id = $1 AND organization_id = $2
       RETURNING payload`,
      [
        propertyId,
        organizationId,
        JSON.stringify({
          listingStatus: "pending",
          listed: false,
          listingReviewNote: "",
          listingSubmittedAt: new Date().toISOString(),
        }),
      ],
    );
    const payload = asRecord(updated.rows[0]?.payload);
    return res.json({
      listingStatus: propertyListingStatusFromPayload(payload),
      marketplaceListed: isPropertyVisibleOnMarketplace(payload),
    });
  }),
);
