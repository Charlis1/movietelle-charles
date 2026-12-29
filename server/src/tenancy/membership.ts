import type { NextFunction, Request, Response } from "express";
import {
  findOrganizationMemberRole,
  upsertOrganizationMember,
} from "../repositories/tenancy-organization-members.js";
import { applyPendingMemberInvites } from "./member-invites.js";

export type OrganizationMemberRole = "owner" | "admin" | "staff";

declare global {
  namespace Express {
    interface Request {
      organizationMemberRole?: OrganizationMemberRole;
    }
  }
}

export async function getOrganizationMemberRole(
  userId: string,
  organizationId: string,
): Promise<OrganizationMemberRole | null> {
  return findOrganizationMemberRole(userId, organizationId);
}

export async function addOrganizationMember(
  userId: string,
  organizationId: string,
  role: OrganizationMemberRole = "owner",
): Promise<void> {
  await upsertOrganizationMember(userId, organizationId, role);
}

export async function userHasOrganizationMembership(
  userId: string,
  organizationId: string,
): Promise<boolean> {
  const role = await getOrganizationMemberRole(userId, organizationId);
  return role !== null;
}

export function requireOrganizationMembership() {
  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const admin = req.adminUser;
    if (!admin) {
      res
        .status(401)
        .json({ error: { message: "Admin authentication required." } });
      return;
    }

    const organization = req.organization;
    if (!organization) {
      res.status(403).json({
        error: { message: "Organization context is required." },
      });
      return;
    }

    let role = await getOrganizationMemberRole(admin.userId, organization.id);
    if (!role) {
      await applyPendingMemberInvites(
        admin.userId,
        admin.email,
        admin.emailVerified,
      );
      role = await getOrganizationMemberRole(admin.userId, organization.id);
    }
    if (!role) {
      res.status(403).json({
        error: { message: "You do not have access to this host workspace." },
      });
      return;
    }

    req.organizationMemberRole = role;
    next();
  };
}
