import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import {
  isVisibleOnMarketplace,
  listingStatusFromPayload,
} from "../tenancy/listing-status.js";
import { requireOrganizationMembership } from "../tenancy/membership.js";
import { requireOrganization } from "../tenancy/organization.js";
import { requireOrganizationRole } from "../tenancy/roles.js";

export const adminOrganizationListingRouter = Router();

adminOrganizationListingRouter.use(requireAdminAuth);
adminOrganizationListingRouter.use(requireOrganization());
adminOrganizationListingRouter.use(requireOrganizationMembership());

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

adminOrganizationListingRouter.get(
  "/listing",
  asyncRoute(async (req, res) => {
    const row = await pool.query<{ slug: string; payload: unknown }>(
      `SELECT slug, payload FROM organizations WHERE id = $1`,
      [req.organization!.id],
    );
    const organization = row.rows[0];
    if (!organization) {
      return res.status(404).json({ error: { message: "Host not found." } });
    }
    const payload = asRecord(organization.payload);
    const listingStatus = listingStatusFromPayload(payload);
    const reviewNote =
      typeof payload.listingReviewNote === "string"
        ? payload.listingReviewNote.trim()
        : "";
    const tagline =
      typeof payload.tagline === "string" ? payload.tagline.trim() : "";
    return res.json({
      slug: organization.slug,
      name:
        typeof payload.name === "string" && payload.name.trim()
          ? payload.name.trim()
          : organization.slug,
      tagline,
      listingStatus,
      marketplaceListed: isVisibleOnMarketplace(payload),
      listingReviewNote: reviewNote || null,
    });
  }),
);

adminOrganizationListingRouter.post(
  "/listing/resubmit",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const row = await pool.query<{ payload: unknown }>(
      `SELECT payload FROM organizations WHERE id = $1`,
      [req.organization!.id],
    );
    const payload = asRecord(row.rows[0]?.payload);
    if (listingStatusFromPayload(payload) !== "rejected") {
      return res.status(409).json({
        error: {
          message: "Only rejected listings can be resubmitted for review.",
        },
      });
    }
    const updated = await pool.query<{ payload: unknown }>(
      `UPDATE organizations
       SET payload = payload || $2::jsonb
       WHERE id = $1
       RETURNING payload`,
      [
        req.organization!.id,
        JSON.stringify({
          listingStatus: "pending",
          listed: false,
          listingReviewNote: "",
        }),
      ],
    );
    const nextPayload = asRecord(updated.rows[0]?.payload);
    return res.json({
      listingStatus: listingStatusFromPayload(nextPayload),
      marketplaceListed: isVisibleOnMarketplace(nextPayload),
    });
  }),
);
