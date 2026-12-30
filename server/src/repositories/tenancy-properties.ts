import { pool } from "../db.js";

export type PropertyPayloadRow = {
  id: string;
  payload: Record<string, unknown>;
};

export type PropertyInventoryResult = {
  rows: PropertyPayloadRow[];
  count: number;
};

export async function findPropertyByIdAndOrganization(
  propertyId: string,
  organizationId: string,
): Promise<PropertyPayloadRow | null> {
  const propertyRow = await pool.query<PropertyPayloadRow>(
    `SELECT id, payload FROM properties WHERE id = $1 AND organization_id = $2`,
    [propertyId, organizationId],
  );
  return propertyRow.rows[0] ?? null;
}

export async function findRoomTypesByProperty(
  propertyId: string,
): Promise<PropertyInventoryResult> {
  const result = await pool.query<PropertyPayloadRow>(
    `SELECT id, payload FROM room_types WHERE property_id = $1`,
    [propertyId],
  );
  return { rows: result.rows, count: result.rowCount ?? 0 };
}

export async function findRoomsByProperty(
  propertyId: string,
): Promise<PropertyInventoryResult> {
  const result = await pool.query<PropertyPayloadRow>(
    `SELECT id, payload FROM rooms WHERE property_id = $1`,
    [propertyId],
  );
  return { rows: result.rows, count: result.rowCount ?? 0 };
}

export async function updatePendingPropertyPayload(
  propertyId: string,
  organizationId: string,
  patchJson: string,
): Promise<{ payload: unknown } | null> {
  const updated = await pool.query<{ payload: unknown }>(
    `UPDATE properties
     SET payload = payload || $3::jsonb
     WHERE id = $1
       AND organization_id = $2
       AND COALESCE(payload->>'listingStatus', 'draft') IN ('draft', 'rejected')
     RETURNING payload`,
    [propertyId, organizationId, patchJson],
  );
  return updated.rows[0] ?? null;
}

export async function updatePendingPropertyListingPayload(
  propertyId: string,
  patchJson: string,
): Promise<{ payload: unknown } | null> {
  const updated = await pool.query<{ payload: unknown }>(
    `UPDATE properties
     SET payload = payload || $2::jsonb
     WHERE id = $1
       AND payload->>'listingStatus' = 'pending'
     RETURNING payload`,
    [propertyId, patchJson],
  );
  return updated.rows[0] ?? null;
}

export async function updateReviewedPropertyListingPayload(
  propertyId: string,
  patchJson: string,
): Promise<{ payload: unknown } | null> {
  const updated = await pool.query<{ payload: unknown }>(
    `UPDATE properties
     SET payload = payload || $2::jsonb
     WHERE id = $1
       AND COALESCE(payload->>'listingStatus', 'draft') IN ('pending', 'approved', 'rejected')
     RETURNING payload`,
    [propertyId, patchJson],
  );
  return updated.rows[0] ?? null;
}

export async function findHostAndPropertyPayload(
  organizationId: string,
  propertyId: string,
): Promise<{
  org_payload: Record<string, unknown>;
  property_payload: Record<string, unknown> | null;
} | null> {
  const result = await pool.query<{
    org_payload: Record<string, unknown>;
    property_payload: Record<string, unknown> | null;
  }>(
    `SELECT o.payload AS org_payload, p.payload AS property_payload
     FROM organizations o
     LEFT JOIN properties p ON p.id = $2 AND p.organization_id = o.id
     WHERE o.id = $1`,
    [organizationId, propertyId],
  );
  return result.rows[0] ?? null;
}
