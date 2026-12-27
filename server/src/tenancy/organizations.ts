import { randomUUID } from "node:crypto";
import { pool } from "../db.js";
import { withTransaction } from "../db/with-transaction.js";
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
  | { kind: "slug_taken" };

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

  const existing = await pool.query(
    "SELECT 1 FROM organizations WHERE slug = $1",
    [slug],
  );
  if (existing.rowCount) {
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
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO organizations (id, slug, payload) VALUES ($1, $2, $3::jsonb)`,
        [id, slug, JSON.stringify(organizationPayload)],
      );
      await client.query(
        `INSERT INTO app_settings (id, payload) VALUES ($1, $2::jsonb)`,
        [id, JSON.stringify(settings)],
      );
      if (input.creatorUserId) {
        await client.query(
          `INSERT INTO organization_members (user_id, organization_id, role)
           VALUES ($1, $2, 'owner')`,
          [input.creatorUserId, id],
        );
      }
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
