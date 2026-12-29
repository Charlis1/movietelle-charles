import {
  httpCreateHostOrganization,
  type CreateHostOrganizationInput,
} from "@/services/repositories/organizations-api";
import {
  httpGetHostListingSummary,
  httpResubmitHostListing,
  type HostListingSummary,
} from "@/services/repositories/organization-listing-api";
import {
  httpGetHostOrganizationTeam,
  httpInviteHostOrganizationMember,
  httpPatchHostOrganizationProfile,
  httpRemoveHostOrganizationMember,
  httpRevokeHostOrganizationInvite,
  httpUpdateHostOrganizationMemberRole,
  type HostOrganizationTeam,
  type OrganizationMemberRole,
} from "@/services/repositories/organization-members-api";

export type {
  CreateHostOrganizationInput,
  HostListingSummary,
  HostOrganizationTeam,
  OrganizationMemberRole,
};

export function fetchHostListingSummary(): Promise<HostListingSummary> {
  return httpGetHostListingSummary();
}

export function resubmitHostListing(): Promise<void> {
  return httpResubmitHostListing();
}

export function createHostOrganization(input: CreateHostOrganizationInput) {
  return httpCreateHostOrganization(input);
}

export function fetchHostOrganizationTeam(): Promise<HostOrganizationTeam> {
  return httpGetHostOrganizationTeam();
}

export function patchHostOrganizationProfile(input: {
  name: string;
  tagline: string;
}) {
  return httpPatchHostOrganizationProfile(input);
}

export function inviteHostOrganizationMember(input: {
  email: string;
  role: OrganizationMemberRole;
}) {
  return httpInviteHostOrganizationMember(input);
}

export function updateHostOrganizationMemberRole(
  userId: string,
  role: OrganizationMemberRole,
) {
  return httpUpdateHostOrganizationMemberRole(userId, role);
}

export function removeHostOrganizationMember(userId: string) {
  return httpRemoveHostOrganizationMember(userId);
}

export function revokeHostOrganizationInvite(inviteId: string) {
  return httpRevokeHostOrganizationInvite(inviteId);
}
