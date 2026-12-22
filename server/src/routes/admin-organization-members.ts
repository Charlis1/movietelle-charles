import { randomUUID } from "node:crypto";
import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { isOrganizationMemberRole } from "../tenancy/member-invites.js";
import {
  getOrganizationMemberRole,
  requireOrganizationMembership,
  type OrganizationMemberRole,
} from "../tenancy/membership.js";
import { requireOrganization } from "../tenancy/organization.js";
import { requireOrganizationRole } from "../tenancy/roles.js";

export const adminOrganizationMembersRouter = Router();

adminOrganizationMembersRouter.use(requireAdminAuth);
adminOrganizationMembersRouter.use(requireOrganization());
adminOrganizationMembersRouter.use(requireOrganizationMembership());

function errorMessage(message: string) {
  return { error: { message } };
}

function normalizeInviteEmail(email: string): string {
  return email.trim().toLowerCase();
}

function staffProfileLabel(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const first =
    typeof record.firstName === "string" ? record.firstName.trim() : "";
  const last =
    typeof record.lastName === "string" ? record.lastName.trim() : "";
  const combined = `${first} ${last}`.trim();
  return combined.length > 0 ? combined : null;
}

function canAssignRole(
  actorRole: OrganizationMemberRole,
  targetRole: OrganizationMemberRole,
): boolean {
  if (targetRole === "owner") {
    return actorRole === "owner";
  }
  return actorRole === "owner" || actorRole === "admin";
}

/** Owners manage everyone; admins manage staff only. */
function canManageMember(
  actorRole: OrganizationMemberRole,
  targetRole: OrganizationMemberRole,
): boolean {
  if (targetRole === "owner" || targetRole === "admin") {
    return actorRole === "owner";
  }
  return actorRole === "owner" || actorRole === "admin";
}

async function countOwners(organizationId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count
     FROM organization_members
     WHERE organization_id = $1 AND role = 'owner'`,
    [organizationId],
  );
  return Number(result.rows[0]?.count ?? 0);
}

adminOrganizationMembersRouter.patch(
  "/profile",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const body =
      req.body && typeof req.body === "object"
        ? (req.body as Record<string, unknown>)
        : {};
    const organizationId = req.organization!.id;
    const row = await pool.query<{ payload: unknown }>(
      `SELECT payload FROM organizations WHERE id = $1`,
      [organizationId],
    );
    if (!row.rows[0]) {
      return res.status(404).json(errorMessage("Host not found."));
    }

    const patch: Record<string, unknown> = {};
    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (name.length < 2) {
        return res
          .status(400)
          .json(errorMessage("Host name must be at least 2 characters."));
      }
      patch.name = name;
    }
    if (typeof body.tagline === "string") {
      patch.tagline = body.tagline.trim().slice(0, 240);
    }

    if (Object.keys(patch).length === 0) {
      return res
        .status(400)
        .json(errorMessage("Provide a host name and/or tagline to update."));
    }

    const updated = await pool.query<{ slug: string; payload: unknown }>(
      `UPDATE organizations
       SET payload = payload || $2::jsonb
       WHERE id = $1
       RETURNING slug, payload`,
      [organizationId, JSON.stringify(patch)],
    );
    const organization = updated.rows[0];
    const payload =
      organization.payload &&
      typeof organization.payload === "object" &&
      !Array.isArray(organization.payload)
        ? (organization.payload as Record<string, unknown>)
        : {};
    const name =
      typeof payload.name === "string" && payload.name.trim()
        ? payload.name.trim()
        : organization.slug;
    const tagline =
      typeof payload.tagline === "string" ? payload.tagline.trim() : "";

    if (typeof patch.name === "string") {
      const settingsRow = await pool.query<{ payload: unknown }>(
        `SELECT payload FROM app_settings WHERE id = $1`,
        [organizationId],
      );
      const settingsPayload =
        settingsRow.rows[0]?.payload &&
        typeof settingsRow.rows[0].payload === "object" &&
        !Array.isArray(settingsRow.rows[0].payload)
          ? (settingsRow.rows[0].payload as Record<string, unknown>)
          : {};
      await pool.query(
        `INSERT INTO app_settings (id, payload) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [
          organizationId,
          JSON.stringify({ ...settingsPayload, propertyName: patch.name }),
        ],
      );
    }

    return res.json({
      slug: organization.slug,
      name,
      tagline,
    });
  }),
);

adminOrganizationMembersRouter.get(
  "/members",
  requireOrganizationRole("staff"),
  asyncRoute(async (req, res) => {
    const organizationId = req.organization!.id;
    const membersResult = await pool.query<{
      user_id: string;
      role: OrganizationMemberRole;
      member_email: string | null;
      created_at: Date;
      staff_payload: unknown;
    }>(
      `SELECT m.user_id, m.role, m.member_email, m.created_at, sp.payload AS staff_payload
       FROM organization_members m
       LEFT JOIN staff_profiles sp ON sp.user_id = m.user_id
       WHERE m.organization_id = $1
       ORDER BY
         CASE m.role
           WHEN 'owner' THEN 0
           WHEN 'admin' THEN 1
           ELSE 2
         END,
         m.created_at`,
      [organizationId],
    );

    const invitesResult = await pool.query<{
      id: string;
      email: string;
      role: OrganizationMemberRole;
      created_at: Date;
    }>(
      `SELECT id, email, role, created_at
       FROM organization_member_invites
       WHERE organization_id = $1
       ORDER BY created_at`,
      [organizationId],
    );

    const members = membersResult.rows.map((row) => {
      const label = staffProfileLabel(row.staff_payload);
      const email = row.member_email?.trim() || null;
      return {
        userId: row.user_id,
        role: row.role,
        email,
        displayName: label,
        joinedAt: row.created_at.toISOString(),
      };
    });

    const pendingInvites = invitesResult.rows.map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      invitedAt: row.created_at.toISOString(),
    }));

    return res.json({ members, pendingInvites });
  }),
);

adminOrganizationMembersRouter.post(
  "/members/invites",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const organizationId = req.organization!.id;
    const actor = req.organizationMemberRole!;
    const adminUser = req.adminUser!;
    const body =
      req.body && typeof req.body === "object"
        ? (req.body as Record<string, unknown>)
        : {};
    const emailRaw = typeof body.email === "string" ? body.email : "";
    const email = normalizeInviteEmail(emailRaw);
    const roleRaw = typeof body.role === "string" ? body.role : "staff";
    if (!email || !email.includes("@")) {
      return res.status(400).json(errorMessage("Enter a valid email address."));
    }
    if (!isOrganizationMemberRole(roleRaw)) {
      return res
        .status(400)
        .json(errorMessage("Choose owner, admin, or staff."));
    }
    if (!canAssignRole(actor, roleRaw)) {
      return res.status(403).json({
        error: { message: "You cannot assign that role." },
      });
    }

    const existingMember = await pool.query(
      `SELECT 1
       FROM organization_members m
       WHERE m.organization_id = $1
         AND (
           lower(m.member_email) = $2
           OR m.user_id IN (
             SELECT user_id FROM staff_profiles
             WHERE lower(payload->>'email') = $2
           )
         )`,
      [organizationId, email],
    );
    if (existingMember.rowCount) {
      return res
        .status(409)
        .json(errorMessage("That person is already on this team."));
    }

    const inviteId = `ominv_${randomUUID()}`;
    try {
      await pool.query(
        `INSERT INTO organization_member_invites
         (id, organization_id, email, role, created_by_user_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [inviteId, organizationId, email, roleRaw, adminUser.userId],
      );
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code: string }).code)
          : "";
      if (code === "23505") {
        return res
          .status(409)
          .json(errorMessage("An invite is already pending for that email."));
      }
      throw error;
    }

    return res.status(201).json({
      invite: {
        id: inviteId,
        email,
        role: roleRaw,
      },
    });
  }),
);

adminOrganizationMembersRouter.patch(
  "/members/:userId",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const organizationId = req.organization!.id;
    const actor = req.organizationMemberRole!;
    const targetUserId = String(req.params.userId ?? "");
    const body =
      req.body && typeof req.body === "object"
        ? (req.body as Record<string, unknown>)
        : {};
    const roleRaw = typeof body.role === "string" ? body.role : "";
    if (!isOrganizationMemberRole(roleRaw)) {
      return res
        .status(400)
        .json(errorMessage("Choose owner, admin, or staff."));
    }
    if (!canAssignRole(actor, roleRaw)) {
      return res.status(403).json({
        error: { message: "You cannot assign that role." },
      });
    }

    const currentRole = await getOrganizationMemberRole(
      targetUserId,
      organizationId,
    );
    if (!currentRole) {
      return res.status(404).json(errorMessage("Team member not found."));
    }
    if (!canManageMember(actor, currentRole)) {
      return res.status(403).json({
        error: { message: "You cannot manage a team member with that role." },
      });
    }

    if (currentRole === "owner" && roleRaw !== "owner") {
      const owners = await countOwners(organizationId);
      if (owners <= 1) {
        return res.status(409).json({
          error: {
            message: "This workspace must keep at least one owner.",
          },
        });
      }
    }

    await pool.query(
      `UPDATE organization_members SET role = $3
       WHERE user_id = $1 AND organization_id = $2`,
      [targetUserId, organizationId, roleRaw],
    );

    return res.json({ userId: targetUserId, role: roleRaw });
  }),
);

adminOrganizationMembersRouter.delete(
  "/members/:userId",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const organizationId = req.organization!.id;
    const adminUser = req.adminUser!;
    const actor = req.organizationMemberRole!;
    const targetUserId = String(req.params.userId ?? "");

    if (targetUserId === adminUser.userId) {
      return res
        .status(409)
        .json(errorMessage("You cannot remove yourself from the team."));
    }

    const currentRole = await getOrganizationMemberRole(
      targetUserId,
      organizationId,
    );
    if (!currentRole) {
      return res.status(404).json(errorMessage("Team member not found."));
    }
    if (!canManageMember(actor, currentRole)) {
      return res.status(403).json({
        error: { message: "You cannot manage a team member with that role." },
      });
    }

    if (currentRole === "owner") {
      const owners = await countOwners(organizationId);
      if (owners <= 1) {
        return res.status(409).json({
          error: {
            message: "This workspace must keep at least one owner.",
          },
        });
      }
    }

    await pool.query(
      `DELETE FROM organization_members
       WHERE user_id = $1 AND organization_id = $2`,
      [targetUserId, organizationId],
    );

    return res.status(204).end();
  }),
);

adminOrganizationMembersRouter.delete(
  "/members/invites/:inviteId",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const organizationId = req.organization!.id;
    const inviteId = String(req.params.inviteId ?? "");
    const result = await pool.query(
      `DELETE FROM organization_member_invites
       WHERE id = $1 AND organization_id = $2`,
      [inviteId, organizationId],
    );
    if (!result.rowCount) {
      return res.status(404).json(errorMessage("Invite not found."));
    }
    return res.status(204).end();
  }),
);
