import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { applyPendingMemberInvites } from "../tenancy/member-invites.js";
export const adminMembershipsRouter = Router();

adminMembershipsRouter.use(requireAdminAuth);

type MembershipRow = {
  organization_id: string;
  slug: string;
  role: string;
  payload: { name?: string };
};

adminMembershipsRouter.get(
  "/",
  asyncRoute(async (req, res) => {
    if (!req.adminUser) {
      return res.json({ memberships: [] });
    }

    await applyPendingMemberInvites(
      req.adminUser.userId,
      req.adminUser.email,
      req.adminUser.emailVerified,
    );

    const result = await pool.query<MembershipRow>(
      `SELECT m.organization_id, m.role, o.slug, o.payload
       FROM organization_members m
       JOIN organizations o ON o.id = m.organization_id
       WHERE m.user_id = $1
       ORDER BY o.slug`,
      [req.adminUser.userId],
    );

    const memberships = result.rows.map((row) => ({
      organizationId: row.organization_id,
      slug: row.slug,
      role: row.role,
      name:
        typeof row.payload?.name === "string" && row.payload.name.trim()
          ? row.payload.name.trim()
          : row.slug,
    }));

    return res.json({ memberships });
  }),
);
