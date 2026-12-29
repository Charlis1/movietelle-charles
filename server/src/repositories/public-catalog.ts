import { pool } from "../db.js";
import type { Identified } from "../snapshot/app-data.js";

export type PublicCatalogRows = {
  properties: Array<{ id: string; payload: Record<string, unknown> }>;
  roomTypes: Array<{
    id: string;
    property_id: string;
    payload: Record<string, unknown>;
  }>;
  rooms: Array<{
    id: string;
    property_id: string;
    payload: Record<string, unknown>;
  }>;
  roomBlocks: Array<Identified>;
  reservations: Array<Identified>;
  bookingHolds: Array<Identified>;
  settingsRows: Array<{ payload: Record<string, unknown> }>;
};

export async function loadPublicCatalogRows(
  organizationId: string,
): Promise<PublicCatalogRows> {
  const orgId = organizationId;

  const [
    properties,
    roomTypes,
    rooms,
    roomBlocks,
    reservations,
    bookingHolds,
    settingsRows,
  ] = await Promise.all([
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      "SELECT id, payload FROM properties WHERE organization_id = $1",
      [orgId],
    ),
    pool.query<{
      id: string;
      property_id: string;
      payload: Record<string, unknown>;
    }>(
      `SELECT rt.id, rt.property_id, rt.payload
       FROM room_types rt
       JOIN properties p ON p.id = rt.property_id
       WHERE p.organization_id = $1
       ORDER BY rt.id`,
      [orgId],
    ),
    pool.query<{
      id: string;
      property_id: string;
      payload: Record<string, unknown>;
    }>(
      `SELECT r.id, r.property_id, r.payload
       FROM rooms r
       JOIN properties p ON p.id = r.property_id
       WHERE p.organization_id = $1`,
      [orgId],
    ),
    pool.query<Identified>(
      `SELECT rb.id,
              rb.room_id AS "roomId",
              rb.starts_on::text AS "from",
              rb.ends_on::text AS "to",
              rb.reason
       FROM room_blocks rb
       JOIN rooms r ON r.id = rb.room_id
       JOIN properties p ON p.id = r.property_id
       WHERE p.organization_id = $1
       ORDER BY rb.starts_on`,
      [orgId],
    ),
    // Occupancy only: never publish guest, payment, or registration data.
    pool.query<Identified>(
      `SELECT r.id,
                r.property_id AS "propertyId",
                r.room_id AS "roomId",
                r.check_in::text AS "checkIn",
                r.check_out::text AS "checkOut",
                r.operational_status AS "operationalStatus"
         FROM reservations r
         JOIN properties p ON p.id = r.property_id
         WHERE p.organization_id = $1
           AND r.booking_status <> 'cancelled'
           AND r.operational_status NOT IN ('cancelled', 'expired')`,
      [orgId],
    ),
    pool.query<Identified>(
      `SELECT bh.id,
                bh.payload->>'propertyId' AS "propertyId",
                bh.payload->>'roomId' AS "roomId",
                bh.payload->>'checkIn' AS "checkIn",
                bh.payload->>'checkOut' AS "checkOut",
                bh.payload->>'status' AS "status",
                bh.payload->>'expiresAt' AS "expiresAt"
         FROM booking_holds bh
         WHERE bh.payload->>'status' = 'active'
           AND (bh.payload->>'expiresAt')::timestamptz > now()
           AND EXISTS (
             SELECT 1 FROM properties p
             WHERE p.organization_id = $1
               AND p.id = bh.payload->>'propertyId'
           )`,
      [orgId],
    ),
    pool.query<{ payload: Record<string, unknown> }>(
      "SELECT payload FROM app_settings WHERE id = $1",
      [orgId],
    ),
  ]);

  return {
    properties: properties.rows,
    roomTypes: roomTypes.rows,
    rooms: rooms.rows,
    roomBlocks: roomBlocks.rows,
    reservations: reservations.rows,
    bookingHolds: bookingHolds.rows,
    settingsRows: settingsRows.rows,
  };
}

export async function loadOrganizationIds(): Promise<string[]> {
  const orgs = await pool.query<{ id: string }>(
    `SELECT id FROM organizations ORDER BY slug`,
  );
  return orgs.rows.map((row) => row.id);
}
