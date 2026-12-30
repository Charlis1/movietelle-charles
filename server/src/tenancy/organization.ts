import type { NextFunction, Request, Response } from "express";
import {
  findOrganizationBySlug,
  findOrganizationForUser,
} from "../repositories/tenancy-organizations.js";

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

const ORGANIZATION_HEADER = "x-organization-slug";

/**
 * MovieTelle is one hosted, multi-tenant deployment: tenants (hosts) never
 * deploy this project, so there is no per-deployment tenant slug. The
 * explicit slug comes from the request — the `/hosts/[slug]` route on
 * public/storefront and admin paths — or is absent on platform-level pages
 * (landing, marketplace, guest token flows), which operate across hosts or
 * derive the organization from the record being accessed.
 */
export function organizationSlugFromRequest(req: Request): string {
  const header = req.headers[ORGANIZATION_HEADER];
  if (typeof header === "string" && header.trim()) {
    return header.trim().toLowerCase();
  }
  return "";
}

export async function resolveOrganizationBySlug(
  slug: string,
): Promise<Organization | null> {
  if (!slug) {
    return null;
  }
  return findOrganizationBySlug(slug);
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
    const organization = slug
      ? await resolveOrganizationBySlug(slug)
      : req.adminUser?.userId
        ? await findOrganizationForUser(req.adminUser.userId)
        : null;
    if (!organization) {
      if (required) {
        res.status(404).json({ error: { message: "Organization not found." } });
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
