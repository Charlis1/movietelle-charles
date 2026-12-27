import { randomUUID } from "node:crypto";
import { pool } from "../db.js";
import { asRecord } from "../lib/unknown.js";
import {
  isOrganizationMemberRole,
  normalizeInviteEmail,
} from "./member-invites.js";
import {
  getOrganizationMemberRole,
  type OrganizationMemberRole,
} from "./membership.js";

export type { OrganizationMemberRole };

export type OrganizationMemberView = {
  userId: string;
  role: OrganizationMemberRole;
  email: string | null;
  displayName: string | null;
  joinedAt: string;
};

export type PendingInviteView = {
  id: string;
  email: string;
  role: OrganizationMemberRole;
  invitedAt: string;
};

function staffProfileLabel(payload: unknown): string | null {
  const record = asRecord(payload);
  const first =
    typeof record.firstName === "string" ? record.firstName.trim() : "";
  const last =
    typeof record.lastName === "string" ? record.lastName.trim() : "";
  const combined = `${first} ${last}`.trim();
  return combined.length > 0 ? combined : null;
}

export function canAssignRole(
  actorRole: OrganizationMemberRole,
  targetRole: OrganizationMemberRole,
): boolean {
  if (targetRole === "owner") {
    return actorRole === "owner";
  }
  return actorRole === "owner" || actorRole === "admin";
}

/** Owners manage everyone; admins manage staff only. */
export function canManageMember(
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

export type UpdateHostProfileResult =
  | { kind: "updated"; slug: string; name: string; tagline: string }
  | { kind: "not_found" }
  | { kind: "invalid_name" }
  | { kind: "empty_patch" };

export async function updateHostProfile(
  organizationId: string,
  body: Record<string, unknown>,
): Promise<UpdateHostProfileResult> {
  const row = await pool.query<{ payload: unknown }>(
    `SELECT payload FROM organizations WHERE id = $1`,
    [organizationId],
  );
  if (!row.rows[0]) {
    return { kind: "not_found" };
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (name.length < 2) {
      return { kind: "invalid_name" };
    }
    patch.name = name;
  }
  if (typeof body.tagline === "string") {
    patch.tagline = body.tagline.trim().slice(0, 240);
  }

  if (Object.keys(patch).length === 0) {
    return { kind: "empty_patch" };
  }

  const updated = await pool.query<{ slug: string; payload: unknown }>(
    `UPDATE organizations
     SET payload = payload || $2::jsonb
     WHERE id = $1
     RETURNING slug, payload`,
    [organizationId, JSON.stringify(patch)],
  );
  const organization = updated.rows[0]!;
  const payload = asRecord(organization.payload);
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
    const settingsPayload = asRecord(settingsRow.rows[0]?.payload);
    await pool.query(
      `INSERT INTO app_settings (id, payload) VALUES ($1, $2::jsonb)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
      [
        organizationId,
        JSON.stringify({ ...settingsPayload, propertyName: patch.name }),
      ],
    );
  }

  return { kind: "updated", slug: organization.slug, name, tagline };
}

export async function listOrganizationMembers(organizationId: string): Promise<{
  members: OrganizationMemberView[];
  pendingInvites: PendingInviteView[];
}> {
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

  const members = membersResult.rows.map((row) => ({
    userId: row.user_id,
    role: row.role,
    email: row.member_email?.trim() || null,
    displayName: staffProfileLabel(row.staff_payload),
    joinedAt: row.created_at.toISOString(),
  }));

  const pendingInvites = invitesResult.rows.map((row) => ({
    id: row.id,
    email: row.email,
    role: row.role,
    invitedAt: row.created_at.toISOString(),
  }));

  return { members, pendingInvites };
}

export type InviteMemberResult =
  | {
      kind: "created";
      invite: { id: string; email: string; role: OrganizationMemberRole };
    }
  | { kind: "invalid_email" }
  | { kind: "invalid_role" }
  | { kind: "forbidden_role" }
  | { kind: "already_member" }
  | { kind: "invite_pending" };

export async function inviteOrganizationMember(input: {
  organizationId: string;
  actorRole: OrganizationMemberRole;
  createdByUserId: string;
  emailRaw: string;
  roleRaw: string;
}): Promise<InviteMemberResult> {
  const email = normalizeInviteEmail(input.emailRaw);
  if (!email || !email.includes("@")) {
    return { kind: "invalid_email" };
  }
  if (!isOrganizationMemberRole(input.roleRaw)) {
    return { kind: "invalid_role" };
  }
  if (!canAssignRole(input.actorRole, input.roleRaw)) {
    return { kind: "forbidden_role" };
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
    [input.organizationId, email],
  );
  if (existingMember.rowCount) {
    return { kind: "already_member" };
  }

  const inviteId = `ominv_${randomUUID()}`;
  try {
    await pool.query(
      `INSERT INTO organization_member_invites
       (id, organization_id, email, role, created_by_user_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        inviteId,
        input.organizationId,
        email,
        input.roleRaw,
        input.createdByUserId,
      ],
    );
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code: string }).code)
        : "";
    if (code === "23505") {
      return { kind: "invite_pending" };
    }
    throw error;
  }

  return {
    kind: "created",
    invite: { id: inviteId, email, role: input.roleRaw },
  };
}

export type ChangeMemberRoleResult =
  | { kind: "updated"; userId: string; role: OrganizationMemberRole }
  | { kind: "invalid_role" }
  | { kind: "forbidden_role" }
  | { kind: "not_found" }
  | { kind: "forbidden_manage" }
  | { kind: "last_owner" };

export async function changeOrganizationMemberRole(input: {
  organizationId: string;
  actorRole: OrganizationMemberRole;
  targetUserId: string;
  roleRaw: string;
}): Promise<ChangeMemberRoleResult> {
  if (!isOrganizationMemberRole(input.roleRaw)) {
    return { kind: "invalid_role" };
  }
  if (!canAssignRole(input.actorRole, input.roleRaw)) {
    return { kind: "forbidden_role" };
  }

  const currentRole = await getOrganizationMemberRole(
    input.targetUserId,
    input.organizationId,
  );
  if (!currentRole) {
    return { kind: "not_found" };
  }
  if (!canManageMember(input.actorRole, currentRole)) {
    return { kind: "forbidden_manage" };
  }

  if (currentRole === "owner" && input.roleRaw !== "owner") {
    const owners = await countOwners(input.organizationId);
    if (owners <= 1) {
      return { kind: "last_owner" };
    }
  }

  await pool.query(
    `UPDATE organization_members SET role = $3
     WHERE user_id = $1 AND organization_id = $2`,
    [input.targetUserId, input.organizationId, input.roleRaw],
  );

  return { kind: "updated", userId: input.targetUserId, role: input.roleRaw };
}

export type RemoveMemberResult =
  | { kind: "removed" }
  | { kind: "self_remove" }
  | { kind: "not_found" }
  | { kind: "forbidden_manage" }
  | { kind: "last_owner" };

export async function removeOrganizationMember(input: {
  organizationId: string;
  actorRole: OrganizationMemberRole;
  actorUserId: string;
  targetUserId: string;
}): Promise<RemoveMemberResult> {
  if (input.targetUserId === input.actorUserId) {
    return { kind: "self_remove" };
  }

  const currentRole = await getOrganizationMemberRole(
    input.targetUserId,
    input.organizationId,
  );
  if (!currentRole) {
    return { kind: "not_found" };
  }
  if (!canManageMember(input.actorRole, currentRole)) {
    return { kind: "forbidden_manage" };
  }

  if (currentRole === "owner") {
    const owners = await countOwners(input.organizationId);
    if (owners <= 1) {
      return { kind: "last_owner" };
    }
  }

  await pool.query(
    `DELETE FROM organization_members
     WHERE user_id = $1 AND organization_id = $2`,
    [input.targetUserId, input.organizationId],
  );

  return { kind: "removed" };
}

export async function deleteOrganizationMemberInvite(input: {
  organizationId: string;
  inviteId: string;
}): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM organization_member_invites
     WHERE id = $1 AND organization_id = $2`,
    [input.inviteId, input.organizationId],
  );
  return (result.rowCount ?? 0) > 0;
}

export type UserMembershipView = {
  organizationId: string;
  slug: string;
  role: string;
  name: string;
};

export async function listUserMemberships(
  userId: string,
): Promise<UserMembershipView[]> {
  const result = await pool.query<{
    organization_id: string;
    slug: string;
    role: string;
    payload: { name?: string };
  }>(
    `SELECT m.organization_id, m.role, o.slug, o.payload
     FROM organization_members m
     JOIN organizations o ON o.id = m.organization_id
     WHERE m.user_id = $1
     ORDER BY o.slug`,
    [userId],
  );

  return result.rows.map((row) => ({
    organizationId: row.organization_id,
    slug: row.slug,
    role: row.role,
    name:
      typeof row.payload?.name === "string" && row.payload.name.trim()
        ? row.payload.name.trim()
        : row.slug,
  }));
}
