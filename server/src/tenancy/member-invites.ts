import { pool } from "../db.js";
import { withTransaction } from "../db/with-transaction.js";
import type { OrganizationMemberRole } from "./membership.js";

export function normalizeInviteEmail(email: string): string {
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
  const invites = await pool.query<{ id: string }>(
    `SELECT id FROM organization_member_invites WHERE lower(email) = $1`,
    [normalized],
  );

  let accepted = 0;
  for (const invite of invites.rows) {
    // Claim the invite and grant membership atomically: a concurrent request
    // can only see the invite before it is deleted, and a crash can't leave a
    // membership without consuming the invite (or vice versa).
    accepted += await withTransaction(async (client) => {
      const claimed = await client.query<{
        organization_id: string;
        role: OrganizationMemberRole;
        email: string;
      }>(
        `DELETE FROM organization_member_invites
         WHERE id = $1
         RETURNING organization_id, role, email`,
        [invite.id],
      );
      const row = claimed.rows[0];
      if (!row) {
        return 0;
      }
      await client.query(
        `INSERT INTO organization_members (user_id, organization_id, role, member_email)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, organization_id) DO UPDATE
         SET member_email = EXCLUDED.member_email`,
        [
          userId,
          row.organization_id,
          row.role,
          normalizeInviteEmail(row.email),
        ],
      );
      return 1;
    });
  }
  return accepted;
}

export function isOrganizationMemberRole(
  value: string,
): value is OrganizationMemberRole {
  return value === "owner" || value === "admin" || value === "staff";
}
