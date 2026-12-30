import { pool } from "../db.js";
import { localTimestampExpr } from "./stay-timestamps.js";
import type { Identified } from "../snapshot/app-data.js";
import {
  marketplaceListingSqlClause,
  propertyMarketplaceListingSqlClause,
} from "../tenancy/listing-status.js";

export type PublicCatalogRows = {
  organizationApproved: boolean;
  properties: Array<{
    id: string;
    organization_id?: string;
    payload: Record<string, unknown>;
  }>;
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
  todayIso: string,
): Promise<PublicCatalogRows> {
  const orgId = organizationId;
  const approvedProperty = propertyMarketplaceListingSqlClause("p");

  const [
    orgRows,
    properties,
    roomTypes,
    rooms,
    roomBlocks,
    reservations,
    bookingHolds,
    settingsRows,
  ] = await Promise.all([
    pool.query<{ approved: boolean }>(
      `SELECT ${marketplaceListingSqlClause("o")} AS approved
       FROM organizations o
       WHERE o.id = $1`,
      [orgId],
    ),
    pool.query<{
      id: string;
      organization_id: string;
      payload: Record<string, unknown>;
    }>(
      `SELECT p.id, p.organization_id, p.payload
       FROM properties p
       JOIN organizations o ON o.id = p.organization_id
       WHERE p.organization_id = $1
         AND ${marketplaceListingSqlClause("o")}
         AND ${approvedProperty}`,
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
       JOIN organizations o ON o.id = p.organization_id
       WHERE p.organization_id = $1
         AND ${marketplaceListingSqlClause("o")}
         AND ${approvedProperty}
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
       JOIN organizations o ON o.id = p.organization_id
       WHERE p.organization_id = $1
         AND ${marketplaceListingSqlClause("o")}
         AND ${approvedProperty}
         AND COALESCE((r.payload->>'archived')::boolean, false) = false`,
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
       JOIN organizations o ON o.id = p.organization_id
       WHERE p.organization_id = $1
         AND ${marketplaceListingSqlClause("o")}
         AND ${approvedProperty}
         AND rb.ends_on >= $2::date
       ORDER BY rb.starts_on`,
      [orgId, todayIso],
    ),
    // Occupancy only: never publish guest, payment, or registration data.
    pool.query<Identified>(
      `SELECT r.id,
              r.property_id AS "propertyId",
              r.room_id AS "roomId",
              ${localTimestampExpr("r.check_in")} AS "checkIn",
              ${localTimestampExpr("r.check_out")} AS "checkOut",
              r.operational_status AS "operationalStatus"
       FROM reservations r
       JOIN properties p ON p.id = r.property_id
       JOIN organizations o ON o.id = p.organization_id
       WHERE p.organization_id = $1
         AND ${marketplaceListingSqlClause("o")}
         AND ${approvedProperty}
         AND r.booking_status <> 'cancelled'
         AND r.operational_status NOT IN ('cancelled', 'expired')
         AND (r.check_out AT TIME ZONE 'Asia/Manila')::date >= $2::date`,
      [orgId, todayIso],
    ),
    // Anonymize public hold IDs so third parties cannot release another guest's hold.
    pool.query<Identified>(
      `SELECT ('public-hold-' || substr(md5('public:' || bh.id), 1, 16)) AS id,
              bh.payload->>'propertyId' AS "propertyId",
              bh.payload->>'roomId' AS "roomId",
              bh.payload->>'checkIn' AS "checkIn",
              bh.payload->>'checkOut' AS "checkOut",
              bh.payload->>'status' AS "status",
              bh.payload->>'expiresAt' AS "expiresAt"
       FROM booking_holds bh
       JOIN properties p ON p.id = bh.payload->>'propertyId'
       JOIN organizations o ON o.id = p.organization_id
       WHERE p.organization_id = $1
         AND ${marketplaceListingSqlClause("o")}
         AND ${approvedProperty}
         AND bh.payload->>'status' = 'active'
         AND (bh.payload->>'expiresAt')::timestamptz > now()`,
      [orgId],
    ),
    pool.query<{ payload: Record<string, unknown> }>(
      "SELECT payload FROM app_settings WHERE id = $1",
      [orgId],
    ),
  ]);

  return {
    organizationApproved: orgRows.rows[0]?.approved === true,
    properties: properties.rows,
    roomTypes: roomTypes.rows,
    rooms: rooms.rows,
    roomBlocks: roomBlocks.rows,
    reservations: reservations.rows,
    bookingHolds: bookingHolds.rows,
    settingsRows: settingsRows.rows,
  };
}

/**
 * Single batched query across all marketplace-approved organizations and
 * properties (no per-org N+1 loop, no PII, bounded to active/upcoming stays).
 */
export async function loadMarketplaceCatalogRows(
  minDateIso: string,
): Promise<Omit<PublicCatalogRows, "organizationApproved" | "settingsRows">> {
  const approvedOrg = marketplaceListingSqlClause("o");
  const approvedProperty = propertyMarketplaceListingSqlClause("p");

  const [properties, roomTypes, rooms, roomBlocks, reservations, bookingHolds] =
    await Promise.all([
      pool.query<{
        id: string;
        organization_id: string;
        payload: Record<string, unknown>;
      }>(
        `SELECT p.id, p.organization_id, p.payload
       FROM properties p
       JOIN organizations o ON o.id = p.organization_id
       WHERE ${approvedOrg} AND ${approvedProperty}
       ORDER BY o.slug, p.id`,
      ),
      pool.query<{
        id: string;
        property_id: string;
        payload: Record<string, unknown>;
      }>(
        `SELECT rt.id, rt.property_id, rt.payload
       FROM room_types rt
       JOIN properties p ON p.id = rt.property_id
       JOIN organizations o ON o.id = p.organization_id
       WHERE ${approvedOrg} AND ${approvedProperty}
       ORDER BY rt.id`,
      ),
      pool.query<{
        id: string;
        property_id: string;
        payload: Record<string, unknown>;
      }>(
        `SELECT r.id, r.property_id, r.payload
       FROM rooms r
       JOIN properties p ON p.id = r.property_id
       JOIN organizations o ON o.id = p.organization_id
       WHERE ${approvedOrg}
         AND ${approvedProperty}
         AND COALESCE((r.payload->>'archived')::boolean, false) = false`,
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
       JOIN organizations o ON o.id = p.organization_id
       WHERE ${approvedOrg}
         AND ${approvedProperty}
         AND rb.ends_on >= $1::date
       ORDER BY rb.starts_on`,
        [minDateIso],
      ),
      pool.query<Identified>(
        `SELECT r.id,
              r.property_id AS "propertyId",
              r.room_id AS "roomId",
              ${localTimestampExpr("r.check_in")} AS "checkIn",
              ${localTimestampExpr("r.check_out")} AS "checkOut",
              r.operational_status AS "operationalStatus"
       FROM reservations r
       JOIN properties p ON p.id = r.property_id
       JOIN organizations o ON o.id = p.organization_id
       WHERE ${approvedOrg}
         AND ${approvedProperty}
         AND r.booking_status <> 'cancelled'
         AND r.operational_status NOT IN ('cancelled', 'expired')
         AND (r.check_out AT TIME ZONE 'Asia/Manila')::date >= $1::date`,
        [minDateIso],
      ),
      pool.query<Identified>(
        `SELECT ('public-hold-' || substr(md5('public:' || bh.id), 1, 16)) AS id,
              bh.payload->>'propertyId' AS "propertyId",
              bh.payload->>'roomId' AS "roomId",
              bh.payload->>'checkIn' AS "checkIn",
              bh.payload->>'checkOut' AS "checkOut",
              bh.payload->>'status' AS "status",
              bh.payload->>'expiresAt' AS "expiresAt"
       FROM booking_holds bh
       JOIN properties p ON p.id = bh.payload->>'propertyId'
       JOIN organizations o ON o.id = p.organization_id
       WHERE ${approvedOrg}
         AND ${approvedProperty}
         AND bh.payload->>'status' = 'active'
         AND (bh.payload->>'expiresAt')::timestamptz > now()`,
      ),
    ]);

  return {
    properties: properties.rows,
    roomTypes: roomTypes.rows,
    rooms: rooms.rows,
    roomBlocks: roomBlocks.rows,
    reservations: reservations.rows,
    bookingHolds: bookingHolds.rows,
  };
}

export async function loadOrganizationIds(): Promise<string[]> {
  const orgs = await pool.query<{ id: string }>(
    `SELECT o.id
     FROM organizations o
     WHERE ${marketplaceListingSqlClause("o")}
     ORDER BY o.slug`,
  );
  return orgs.rows.map((row) => row.id);
}
