import type { NextFunction, Request, Response } from "express";
import { pool } from "../db.js";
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
  const result = await pool.query<{ role: OrganizationMemberRole }>(
    `SELECT role FROM organization_members
     WHERE user_id = $1 AND organization_id = $2`,
    [userId, organizationId],
  );
  return result.rows[0]?.role ?? null;
}

export async function addOrganizationMember(
  userId: string,
  organizationId: string,
  role: OrganizationMemberRole = "owner",
): Promise<void> {
  await pool.query(
    `INSERT INTO organization_members (user_id, organization_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, organization_id) DO UPDATE SET role = EXCLUDED.role`,
    [userId, organizationId, role],
  );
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
