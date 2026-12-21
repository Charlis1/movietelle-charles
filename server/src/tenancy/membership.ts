import type { NextFunction, Request, Response } from "express";
import { isAdminAuthRequired } from "../admin-auth-config.js";
import { pool } from "../db.js";
import { isPlatformAdminUser } from "./platform-admin.js";

export type OrganizationMemberRole = "owner" | "admin" | "staff";

export async function countOrganizationMembers(
  organizationId: string,
): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM organization_members WHERE organization_id = $1`,
    [organizationId],
  );
  return Number(result.rows[0]?.count ?? 0);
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

export async function listOrganizationsWithoutMembers(): Promise<
  { id: string; slug: string }[]
> {
  const result = await pool.query<{ id: string; slug: string }>(
    `SELECT o.id, o.slug
     FROM organizations o
     WHERE NOT EXISTS (
       SELECT 1 FROM organization_members m
       WHERE m.organization_id = o.id
     )
     ORDER BY o.slug`,
  );
  return result.rows;
}

/** Gives the signed-in user owner access to host workspaces that have no members yet. */
export async function claimUnassignedOrganizations(
  userId: string,
): Promise<void> {
  const orphans = await listOrganizationsWithoutMembers();
  await Promise.all(
    orphans.map((org) => addOrganizationMember(userId, org.id, "owner")),
  );
}

export async function userHasOrganizationMembership(
  userId: string,
  organizationId: string,
): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM organization_members
     WHERE user_id = $1 AND organization_id = $2`,
    [userId, organizationId],
  );
  return (result.rowCount ?? 0) > 0;
}

export function requireOrganizationMembership() {
  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    if (!isAdminAuthRequired()) {
      next();
      return;
    }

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

    if (isPlatformAdminUser(admin.userId)) {
      next();
      return;
    }

    const isMember = await userHasOrganizationMembership(
      admin.userId,
      organization.id,
    );
    if (isMember) {
      next();
      return;
    }

    const memberCount = await countOrganizationMembers(organization.id);
    if (memberCount === 0) {
      await addOrganizationMember(admin.userId, organization.id, "owner");
      next();
      return;
    }

    res.status(403).json({
      error: { message: "You do not have access to this host workspace." },
    });
  };
}
