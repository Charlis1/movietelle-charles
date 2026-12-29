import { randomUUID } from "node:crypto";
import { asRecord } from "../lib/unknown.js";
import {
  deleteOrganizationMemberInvite as deleteInviteRecord,
  findOrganizationInviteRole,
  findOrganizationInvites,
  insertOrganizationMemberInvite,
} from "../repositories/tenancy-member-invites.js";
import {
  deleteOrganizationMemberLocked,
  findOrganizationMembersWithProfiles,
  findUserMembershipRows,
  organizationMemberExistsByEmail,
  updateOrganizationMemberRoleLocked,
} from "../repositories/tenancy-organization-members.js";
import {
  findAppSettingsPayloadById,
  findOrganizationPayloadById,
  updateOrganizationPayload,
  upsertAppSettingsPayload,
} from "../repositories/tenancy-organizations.js";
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

export type UpdateHostProfileResult =
  | { kind: "updated"; slug: string; name: string; tagline: string }
  | { kind: "not_found" }
  | { kind: "invalid_name" }
  | { kind: "empty_patch" };

export async function updateHostProfile(
  organizationId: string,
  body: Record<string, unknown>,
): Promise<UpdateHostProfileResult> {
  const row = await findOrganizationPayloadById(organizationId);
  if (!row) {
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

  const organization = (await updateOrganizationPayload(
    organizationId,
    JSON.stringify(patch),
  ))!;
  const payload = asRecord(organization.payload);
  const name =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim()
      : organization.slug;
  const tagline =
    typeof payload.tagline === "string" ? payload.tagline.trim() : "";

  if (typeof patch.name === "string") {
    const settingsRow = await findAppSettingsPayloadById(organizationId);
    const settingsPayload = asRecord(settingsRow?.payload);
    await upsertAppSettingsPayload(
      organizationId,
      JSON.stringify({ ...settingsPayload, propertyName: patch.name }),
    );
  }

  return { kind: "updated", slug: organization.slug, name, tagline };
}

export async function listOrganizationMembers(organizationId: string): Promise<{
  members: OrganizationMemberView[];
  pendingInvites: PendingInviteView[];
}> {
  const membersResult =
    await findOrganizationMembersWithProfiles(organizationId);
  const invitesResult = await findOrganizationInvites(organizationId);

  const members = membersResult.map((row) => ({
    userId: row.user_id,
    role: row.role,
    email: row.member_email?.trim() || null,
    displayName: staffProfileLabel(row.staff_payload),
    joinedAt: row.created_at.toISOString(),
  }));

  const pendingInvites = invitesResult.map((row) => ({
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

  const existingMember = await organizationMemberExistsByEmail(
    input.organizationId,
    email,
  );
  if (existingMember) {
    return { kind: "already_member" };
  }

  const inviteId = `ominv_${randomUUID()}`;
  try {
    await insertOrganizationMemberInvite({
      id: inviteId,
      organizationId: input.organizationId,
      email,
      role: input.roleRaw,
      createdByUserId: input.createdByUserId,
    });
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

  const outcome = await updateOrganizationMemberRoleLocked({
    targetUserId: input.targetUserId,
    organizationId: input.organizationId,
    role: input.roleRaw,
  });
  if (outcome === "not_found") {
    return { kind: "not_found" };
  }
  if (outcome === "last_owner") {
    return { kind: "last_owner" };
  }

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

  const outcome = await deleteOrganizationMemberLocked({
    targetUserId: input.targetUserId,
    organizationId: input.organizationId,
  });
  if (outcome === "not_found") {
    return { kind: "not_found" };
  }
  if (outcome === "last_owner") {
    return { kind: "last_owner" };
  }

  return { kind: "removed" };
}

export type DeleteInviteResult =
  | { kind: "deleted" }
  | { kind: "not_found" }
  | { kind: "forbidden_manage" };

export async function deleteOrganizationMemberInvite(input: {
  organizationId: string;
  actorRole: OrganizationMemberRole;
  inviteId: string;
}): Promise<DeleteInviteResult> {
  const inviteRole = await findOrganizationInviteRole({
    organizationId: input.organizationId,
    inviteId: input.inviteId,
  });
  if (!inviteRole) {
    return { kind: "not_found" };
  }
  if (!canManageMember(input.actorRole, inviteRole)) {
    return { kind: "forbidden_manage" };
  }
  const deleted = await deleteInviteRecord({
    organizationId: input.organizationId,
    inviteId: input.inviteId,
  });
  return deleted ? { kind: "deleted" } : { kind: "not_found" };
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
  const rows = await findUserMembershipRows(userId);

  return rows.map((row) => ({
    organizationId: row.organization_id,
    slug: row.slug,
    role: row.role,
    name:
      typeof row.payload?.name === "string" && row.payload.name.trim()
        ? row.payload.name.trim()
        : row.slug,
  }));
}
