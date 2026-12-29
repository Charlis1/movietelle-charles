import { pool } from "../db.js";
import { withTransaction } from "../db/with-transaction.js";
import type { TenancyMemberRole } from "./tenancy-organization-members.js";

export type OrganizationInviteRow = {
  id: string;
  email: string;
  role: TenancyMemberRole;
  created_at: Date;
};

export async function findPendingInviteIdsByEmail(
  normalizedEmail: string,
): Promise<string[]> {
  const invites = await pool.query<{ id: string }>(
    `SELECT id FROM organization_member_invites WHERE lower(email) = $1`,
    [normalizedEmail],
  );
  return invites.rows.map((row) => row.id);
}

export async function claimPendingInviteAndAddMember(input: {
  inviteId: string;
  userId: string;
  memberEmail: string;
}): Promise<boolean> {
  // Claim the invite and grant membership atomically: a concurrent request
  // can only see the invite before it is deleted, and a crash can't leave a
  // membership without consuming the invite (or vice versa).
  return withTransaction(async (client) => {
    const claimed = await client.query<{
      organization_id: string;
      role: TenancyMemberRole;
      email: string;
    }>(
      `DELETE FROM organization_member_invites
       WHERE id = $1
       RETURNING organization_id, role, email`,
      [input.inviteId],
    );
    const row = claimed.rows[0];
    if (!row) {
      return false;
    }
    await client.query(
      `INSERT INTO organization_members (user_id, organization_id, role, member_email)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, organization_id) DO UPDATE
       SET member_email = EXCLUDED.member_email`,
      [input.userId, row.organization_id, row.role, input.memberEmail],
    );
    return true;
  });
}

export async function findOrganizationInvites(
  organizationId: string,
): Promise<OrganizationInviteRow[]> {
  const result = await pool.query<OrganizationInviteRow>(
    `SELECT id, email, role, created_at
     FROM organization_member_invites
     WHERE organization_id = $1
     ORDER BY created_at`,
    [organizationId],
  );
  return result.rows;
}

export async function insertOrganizationMemberInvite(input: {
  id: string;
  organizationId: string;
  email: string;
  role: TenancyMemberRole;
  createdByUserId: string;
}): Promise<void> {
  await pool.query(
    `INSERT INTO organization_member_invites
     (id, organization_id, email, role, created_by_user_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      input.id,
      input.organizationId,
      input.email,
      input.role,
      input.createdByUserId,
    ],
  );
}

export async function findOrganizationInviteRole(input: {
  organizationId: string;
  inviteId: string;
}): Promise<TenancyMemberRole | null> {
  const result = await pool.query<{ role: TenancyMemberRole }>(
    `SELECT role FROM organization_member_invites
     WHERE id = $1 AND organization_id = $2`,
    [input.inviteId, input.organizationId],
  );
  return result.rows[0]?.role ?? null;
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
