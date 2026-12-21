import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { requirePlatformAdmin } from "../middleware/require-platform-admin.js";
import { assessPropertyPublicationReadiness } from "../tenancy/property-publication-readiness.js";
import {
  type ListingStatus,
  listingStatusFromPayload,
  propertyListingStatusFromPayload,
} from "../tenancy/listing-status.js";
import { isPlatformAdminUser } from "../tenancy/platform-admin.js";

export const adminMarketplaceListingsRouter = Router();

adminMarketplaceListingsRouter.use(requireAdminAuth);

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

adminMarketplaceListingsRouter.get(
  "/session",
  asyncRoute(async (req, res) => {
    const platformAdmin = req.adminUser
      ? isPlatformAdminUser(req.adminUser.userId)
      : false;
    return res.json({ platformAdmin });
  }),
);

adminMarketplaceListingsRouter.use(requirePlatformAdmin());

adminMarketplaceListingsRouter.get(
  "/listings",
  asyncRoute(async (req, res) => {
    const statusParam = String(req.query.status ?? "pending").toLowerCase();
    const statusFilter =
      statusParam === "approved" ||
      statusParam === "rejected" ||
      statusParam === "pending"
        ? statusParam
        : "pending";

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

    const listings = result.rows.map((row) => {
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

    return res.json({ listings });
  }),
);

adminMarketplaceListingsRouter.patch(
  "/listings/:organizationId",
  asyncRoute(async (req, res) => {
    const organizationId = String(req.params.organizationId ?? "").trim();
    const body =
      req.body && typeof req.body === "object"
        ? (req.body as Record<string, unknown>)
        : {};
    const nextStatus = body.listingStatus;
    if (nextStatus !== "approved" && nextStatus !== "rejected") {
      return res.status(400).json({
        error: { message: "listingStatus must be approved or rejected." },
      });
    }
    const reviewNote =
      typeof body.listingReviewNote === "string"
        ? body.listingReviewNote.trim().slice(0, 500)
        : "";

    const listingStatus = nextStatus as ListingStatus;
    const patch = {
      listingStatus,
      listed: listingStatus === "approved",
      listingReviewNote: listingStatus === "rejected" ? reviewNote : "",
    };

    const updated = await pool.query<{ slug: string; payload: unknown }>(
      `UPDATE organizations
       SET payload = payload || $2::jsonb
       WHERE id = $1
       RETURNING slug, payload`,
      [organizationId, JSON.stringify(patch)],
    );
    const row = updated.rows[0];
    if (!row) {
      return res
        .status(404)
        .json({ error: { message: "Organization not found." } });
    }
    const payload = asRecord(row.payload);
    return res.json({
      organization: {
        organizationId,
        slug: row.slug,
        listingStatus: listingStatusFromPayload(payload),
      },
    });
  }),
);

adminMarketplaceListingsRouter.get(
  "/property-listings",
  asyncRoute(async (req, res) => {
    const statusParam = String(req.query.status ?? "pending").toLowerCase();
    const statusFilter =
      statusParam === "approved" ||
      statusParam === "rejected" ||
      statusParam === "pending"
        ? statusParam
        : "pending";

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

    const listings = await Promise.all(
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

    return res.json({ listings });
  }),
);

adminMarketplaceListingsRouter.patch(
  "/property-listings/:propertyId",
  asyncRoute(async (req, res) => {
    const propertyId = String(req.params.propertyId ?? "").trim();
    const body =
      req.body && typeof req.body === "object"
        ? (req.body as Record<string, unknown>)
        : {};
    const nextStatus = body.listingStatus;
    if (nextStatus !== "approved" && nextStatus !== "rejected") {
      return res.status(400).json({
        error: { message: "listingStatus must be approved or rejected." },
      });
    }
    const reviewNote =
      typeof body.listingReviewNote === "string"
        ? body.listingReviewNote.trim().slice(0, 500)
        : "";

    const listingStatus = nextStatus as ListingStatus;
    const patch = {
      listingStatus,
      listed: listingStatus === "approved",
      listingReviewNote: listingStatus === "rejected" ? reviewNote : "",
    };

    const updated = await pool.query<{ payload: unknown }>(
      `UPDATE properties
       SET payload = payload || $2::jsonb
       WHERE id = $1
         AND payload->>'listingStatus' = 'pending'
       RETURNING payload`,
      [propertyId, JSON.stringify(patch)],
    );
    const row = updated.rows[0];
    if (!row) {
      return res.status(404).json({
        error: {
          message: "Property not found or not awaiting marketplace review.",
        },
      });
    }
    const payload = asRecord(row.payload);
    return res.json({
      property: {
        propertyId,
        listingStatus: propertyListingStatusFromPayload(payload),
      },
    });
  }),
);
