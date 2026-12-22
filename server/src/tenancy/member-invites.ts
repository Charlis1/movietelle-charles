import { pool } from "../db.js";
import {
  addOrganizationMember,
  type OrganizationMemberRole,
} from "./membership.js";

function normalizeInviteEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function applyPendingMemberInvites(
  userId: string,
  email: string | null | undefined,
  emailVerified: boolean,
): Promise<number> {
  if (!emailVerified || !email?.trim()) {
    return 0;
  }
  const normalized = normalizeInviteEmail(email);
  const invites = await pool.query<{
    id: string;
    organization_id: string;
    role: OrganizationMemberRole;
    email: string;
  }>(
    `SELECT id, organization_id, role, email
     FROM organization_member_invites
     WHERE lower(email) = $1`,
    [normalized],
  );

  let accepted = 0;
  for (const invite of invites.rows) {
    await addOrganizationMember(userId, invite.organization_id, invite.role);
    await pool.query(
      `UPDATE organization_members
       SET member_email = $3
       WHERE user_id = $1 AND organization_id = $2`,
      [userId, invite.organization_id, normalizeInviteEmail(invite.email)],
    );
    await pool.query(`DELETE FROM organization_member_invites WHERE id = $1`, [
      invite.id,
    ]);
    accepted += 1;
  }
  return accepted;
}

export function isOrganizationMemberRole(
  value: string,
): value is OrganizationMemberRole {
  return value === "owner" || value === "admin" || value === "staff";
}
