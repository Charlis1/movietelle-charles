import { pool } from "../db.js";

export type OrganizationListingRow = {
  id: string;
  slug: string;
  payload: Record<string, unknown>;
  created_hint: string | null;
};

export type PropertyListingRow = {
  property_id: string;
  property_payload: Record<string, unknown>;
  organization_id: string;
  org_slug: string;
  org_payload: Record<string, unknown>;
  submitted_at: string | null;
};

export async function findOrganizationListingsByStatus(
  statusFilter: string,
): Promise<OrganizationListingRow[]> {
  const result = await pool.query<OrganizationListingRow>(
    `SELECT o.id, o.slug, o.payload, m.created_at::text AS created_hint
     FROM organizations o
     LEFT JOIN LATERAL (
       SELECT MIN(created_at) AS created_at
       FROM organization_members
       WHERE organization_id = o.id
     ) m ON true
     WHERE o.payload->>'listingStatus' = $1
     ORDER BY m.created_at NULLS LAST, o.slug`,
    [statusFilter],
  );
  return result.rows;
}

export async function updateOrganizationListingPayload(
  organizationId: string,
  patchJson: string,
): Promise<{ slug: string; payload: unknown } | null> {
  const updated = await pool.query<{ slug: string; payload: unknown }>(
    `UPDATE organizations
     SET payload = payload || $2::jsonb
     WHERE id = $1
     RETURNING slug, payload`,
    [organizationId, patchJson],
  );
  return updated.rows[0] ?? null;
}

export async function findPropertyListingsByStatus(
  statusFilter: string,
): Promise<PropertyListingRow[]> {
  const result = await pool.query<PropertyListingRow>(
    `SELECT p.id AS property_id,
            p.payload AS property_payload,
            o.id AS organization_id,
            o.slug AS org_slug,
            o.payload AS org_payload,
            p.payload->>'listingSubmittedAt' AS submitted_at
     FROM properties p
     JOIN organizations o ON o.id = p.organization_id
     WHERE p.payload->>'listingStatus' = $1
     ORDER BY p.payload->>'listingSubmittedAt' NULLS LAST, p.id`,
    [statusFilter],
  );
  return result.rows;
}
