import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import { listMarketplaceHosts } from "../public/list-marketplace-hosts.js";
import {
  organizationSlugFromRequest,
  resolveOrganizationBySlug,
} from "../tenancy/organization.js";

export const publicMarketplaceRouter = Router();

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

publicMarketplaceRouter.get(
  "/marketplace/hosts",
  asyncRoute(async (_req, res) => {
    const hosts = await listMarketplaceHosts();
    return res.json({ hosts });
  }),
);

publicMarketplaceRouter.get(
  "/marketplace/hosts/:slug",
  asyncRoute(async (req, res) => {
    const slug = String(req.params.slug ?? "")
      .trim()
      .toLowerCase();
    const organization = await resolveOrganizationBySlug(slug);
    if (!organization) {
      return res
        .status(404)
        .json({ error: { message: "Host not found on the marketplace." } });
    }
    const hosts = await listMarketplaceHosts();
    const host = hosts.find((entry) => entry.slug === organization.slug);
    if (!host) {
      return res
        .status(404)
        .json({ error: { message: "Host is not listed on the marketplace." } });
    }
    return res.json({ host });
  }),
);

publicMarketplaceRouter.get(
  "/tenant",
  asyncRoute(async (req, res) => {
    const slug = organizationSlugFromRequest(req);
    const organization = await resolveOrganizationBySlug(slug);
    if (!organization) {
      return res
        .status(404)
        .json({ error: { message: "Organization not found." } });
    }
    const row = await pool.query<{ payload: Record<string, unknown> }>(
      "SELECT payload FROM organizations WHERE id = $1",
      [organization.id],
    );
    const payload = asRecord(row.rows[0]?.payload);
    const name =
      typeof payload.name === "string" && payload.name.trim()
        ? payload.name.trim()
        : organization.slug;
    const tagline =
      typeof payload.tagline === "string" ? payload.tagline.trim() : "";
    return res.json({
      organization: {
        id: organization.id,
        slug: organization.slug,
        name,
        tagline,
      },
    });
  }),
);
