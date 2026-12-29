import {
  claimPendingInviteAndAddMember,
  findPendingInviteIdsByEmail,
} from "../repositories/tenancy-member-invites.js";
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
  const inviteIds = await findPendingInviteIdsByEmail(normalized);

  let accepted = 0;
  for (const inviteId of inviteIds) {
    // Each claim + membership insert is atomic in the repository transaction.
    if (
      await claimPendingInviteAndAddMember({
        inviteId,
        userId,
        memberEmail: normalized,
      })
    ) {
      accepted += 1;
    }
  }
  return accepted;
}

export function isOrganizationMemberRole(
  value: string,
): value is OrganizationMemberRole {
  return value === "owner" || value === "admin" || value === "staff";
}
