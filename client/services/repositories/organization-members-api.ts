import { throwApiError } from "@/lib/api-error";
import { adminApiFetch } from "@/services/repositories/admin-fetch";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export type OrganizationMemberRole = "owner" | "admin" | "staff";

export type HostOrganizationMember = {
  userId: string;
  role: OrganizationMemberRole;
  email: string | null;
  displayName: string | null;
  joinedAt: string;
};

export type HostOrganizationMemberInvite = {
  id: string;
  email: string;
  role: OrganizationMemberRole;
  invitedAt: string;
};

export type HostOrganizationTeam = {
  members: HostOrganizationMember[];
  pendingInvites: HostOrganizationMemberInvite[];
};

export async function httpGetHostOrganizationTeam(): Promise<HostOrganizationTeam> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/organization/members`,
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to load team members.");
  }
  return (await response.json()) as HostOrganizationTeam;
}

export async function httpInviteHostOrganizationMember(input: {
  email: string;
  role: OrganizationMemberRole;
}): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/organization/members/invites`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to send the team invite.");
  }
}

export async function httpUpdateHostOrganizationMemberRole(
  userId: string,
  role: OrganizationMemberRole,
): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/organization/members/${encodeURIComponent(userId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to update that team member.");
  }
}

export async function httpRemoveHostOrganizationMember(
  userId: string,
): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/organization/members/${encodeURIComponent(userId)}`,
    { method: "DELETE" },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to remove that team member.");
  }
}

export async function httpRevokeHostOrganizationInvite(
  inviteId: string,
): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/organization/members/invites/${encodeURIComponent(inviteId)}`,
    { method: "DELETE" },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to cancel that invite.");
  }
}

export async function httpPatchHostOrganizationProfile(input: {
  name?: string;
  tagline?: string;
}): Promise<{ slug: string; name: string; tagline: string }> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/organization/profile`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to save host profile.");
  }
  return (await response.json()) as {
    slug: string;
    name: string;
    tagline: string;
  };
}
