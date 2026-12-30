import { randomUUID } from "node:crypto";
import {
  insertOrganizationWithSettingsAndOwner,
  organizationSlugExists,
  userHasOrganization,
} from "../repositories/tenancy-organizations.js";
import { defaultWorkspaceSettings } from "../settings/workspace-defaults.js";
import type { ListingStatus } from "./listing-status.js";
import {
  isValidOrganizationSlug,
  normalizeOrganizationSlug,
} from "./slug-rules.js";

export type CreateOrganizationResult =
  | {
      kind: "created";
      organization: { id: string; slug: string; name: string; tagline: string };
    }
  | { kind: "invalid_slug" }
  | { kind: "invalid_name" }
  | { kind: "slug_taken" }
  | { kind: "workspace_limit_reached" };

export async function createOrganization(input: {
  slugRaw: string;
  nameRaw: string;
  taglineRaw: unknown;
  requestedListingStatus: unknown;
  listedRequested: unknown;
  creatorIsPlatformAdmin: boolean;
  creatorUserId: string | null;
}): Promise<CreateOrganizationResult> {
  const slug = normalizeOrganizationSlug(input.slugRaw);
  const name = input.nameRaw.trim();

  if (!isValidOrganizationSlug(slug)) {
    return { kind: "invalid_slug" };
  }
  if (!name) {
    return { kind: "invalid_name" };
  }

  if (input.creatorUserId && !input.creatorIsPlatformAdmin) {
    const alreadyHasWorkspace = await userHasOrganization(input.creatorUserId);
    if (alreadyHasWorkspace) {
      return { kind: "workspace_limit_reached" };
    }
  }

  const existing = await organizationSlugExists(slug);
  if (existing) {
    return { kind: "slug_taken" };
  }

  const id = `org_${randomUUID()}`;
  const tagline =
    typeof input.taglineRaw === "string"
      ? input.taglineRaw.trim().slice(0, 240)
      : "";
  let listingStatus: ListingStatus = "pending";
  if (
    input.creatorIsPlatformAdmin &&
    (input.requestedListingStatus === "approved" ||
      input.listedRequested === true)
  ) {
    listingStatus = "approved";
  }
  const organizationPayload = {
    name,
    tagline,
    listed: listingStatus === "approved",
    listingStatus,
  };
  const settings = {
    ...defaultWorkspaceSettings(),
    propertyName: name,
  };

  try {
    await insertOrganizationWithSettingsAndOwner({
      id,
      slug,
      organizationPayloadJson: JSON.stringify(organizationPayload),
      settingsJson: JSON.stringify(settings),
      creatorUserId: input.creatorUserId,
    });
  } catch (error) {
    // Another request can take the slug between the check and the insert.
    if ((error as { code?: string }).code === "23505") {
      return { kind: "slug_taken" };
    }
    throw error;
  }

  return {
    kind: "created",
    organization: { id, slug, name, tagline },
  };
}
