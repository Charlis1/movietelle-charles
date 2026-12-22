import { randomUUID } from "node:crypto";
import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { defaultWorkspaceSettings } from "../settings/workspace-defaults.js";
import type { ListingStatus } from "../tenancy/listing-status.js";
import { isPlatformAdminUser } from "../tenancy/platform-admin.js";
import {
  isValidOrganizationSlug,
  normalizeOrganizationSlug,
} from "../tenancy/slug-rules.js";

export const adminOrganizationsRouter = Router();

adminOrganizationsRouter.use(requireAdminAuth);

function errorMessage(message: string) {
  return { error: { message } };
}

adminOrganizationsRouter.post(
  "/",
  asyncRoute(async (req, res) => {
    const body =
      req.body && typeof req.body === "object"
        ? (req.body as Record<string, unknown>)
        : {};
    const slug = normalizeOrganizationSlug(String(body.slug ?? ""));
    const name = String(body.name ?? "").trim();

    if (!isValidOrganizationSlug(slug)) {
      return res
        .status(400)
        .json(
          errorMessage(
            "Use a host slug with lowercase letters, numbers, and hyphens (2–48 characters).",
          ),
        );
    }
    if (!name) {
      return res.status(400).json(errorMessage("Host name is required."));
    }

    const existing = await pool.query(
      "SELECT 1 FROM organizations WHERE slug = $1",
      [slug],
    );
    if (existing.rowCount) {
      return res
        .status(409)
        .json(errorMessage("That host slug is already taken."));
    }

    const id = `org_${randomUUID()}`;
    const tagline =
      typeof body.tagline === "string" ? body.tagline.trim().slice(0, 240) : "";
    const platformAutoList =
      Boolean(req.adminUser) && isPlatformAdminUser(req.adminUser!.userId);
    let listingStatus: ListingStatus = "pending";
    if (
      platformAutoList &&
      (body.listingStatus === "approved" || body.listed === true)
    ) {
      listingStatus = "approved";
    }
    const organizationPayload = {
      name,
      tagline,
      listed: listingStatus === "approved",
      listingStatus,
    };
    const settings = {
      ...defaultWorkspaceSettings(),
      propertyName: name,
    };

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO organizations (id, slug, payload) VALUES ($1, $2, $3::jsonb)`,
        [id, slug, JSON.stringify(organizationPayload)],
      );
      await client.query(
        `INSERT INTO app_settings (id, payload) VALUES ($1, $2::jsonb)`,
        [id, JSON.stringify(settings)],
      );
      if (req.adminUser) {
        await client.query(
          `INSERT INTO organization_members (user_id, organization_id, role)
           VALUES ($1, $2, 'owner')`,
          [req.adminUser.userId, id],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      // Another request can take the slug between the check and the insert.
      if ((error as { code?: string }).code === "23505") {
        return res
          .status(409)
          .json(errorMessage("That host slug is already taken."));
      }
      throw error;
    } finally {
      client.release();
    }

    return res.status(201).json({
      organization: {
        id,
        slug,
        name,
        tagline,
      },
    });
  }),
);
