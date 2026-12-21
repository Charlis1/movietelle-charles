import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { requirePlatformAdmin } from "../middleware/require-platform-admin.js";
import {
  type ListingStatus,
  listingStatusFromPayload,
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
