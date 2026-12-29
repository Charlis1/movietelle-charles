import { pool } from "../db.js";

export async function loadPropertyPayload(
  propertyId: string,
  organizationId: string,
): Promise<Record<string, unknown> | null> {
  const result = await pool.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM properties WHERE id = $1 AND organization_id = $2`,
    [propertyId, organizationId],
  );
  return result.rows[0]?.payload ?? null;
}
