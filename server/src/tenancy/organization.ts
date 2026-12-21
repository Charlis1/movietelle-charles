import type { NextFunction, Request, Response } from "express";
import { pool } from "../db.js";

export type Organization = {
  id: string;
  slug: string;
};

declare global {
  namespace Express {
    interface Request {
      organization?: Organization;
    }
  }
}

const DEFAULT_SLUG =
  process.env.DEFAULT_ORGANIZATION_SLUG?.trim().toLowerCase() || "default";

const ORGANIZATION_HEADER = "x-organization-slug";

export function organizationSlugFromRequest(req: Request): string {
  const header = req.headers[ORGANIZATION_HEADER];
  if (typeof header === "string" && header.trim()) {
    return header.trim().toLowerCase();
  }
  return DEFAULT_SLUG;
}

export async function resolveOrganizationBySlug(
  slug: string,
): Promise<Organization | null> {
  const result = await pool.query<{ id: string; slug: string }>(
    `SELECT id, slug FROM organizations WHERE slug = $1`,
    [slug],
  );
  return result.rows[0] ?? null;
}

type OrganizationMiddlewareOptions = {
  required?: boolean;
};

export function requireOrganization(options?: OrganizationMiddlewareOptions) {
  const required = options?.required !== false;
  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const slug = organizationSlugFromRequest(req);
    const organization = await resolveOrganizationBySlug(slug);
    if (!organization) {
      if (required) {
        res
          .status(404)
          .json({ error: { message: "Organization not found." } });
        return;
      }
      next();
      return;
    }
    req.organization = organization;
    next();
  };
}

export function requireOrganizationOnRequest(
  req: Request,
): Organization | null {
  return req.organization ?? null;
}