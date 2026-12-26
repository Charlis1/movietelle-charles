import { pool } from "../db.js";
import { mergeWorkspaceSettings } from "../settings/workspace-defaults.js";
import { isPropertyVisibleOnMarketplace } from "../tenancy/listing-status.js";
import { withoutAccessInstructions } from "./property-access.js";
import {
  type AppData,
  type Identified,
  upsertById,
} from "../snapshot/app-data.js";

function emptyCatalog(): AppData {
  return {
    properties: [],
    roomTypes: [],
    rooms: [],
    guests: [],
    registrations: [],
    reservations: [],
    payments: [],
    checkIns: [],
    checkOuts: [],
    activities: [],
    tasks: [],
    bookingHolds: [],
    roomBlocks: [],
    bookingAttempts: [],
    paymentTransactions: [],
    settings: {},
  };
}

export async function buildPublicCatalog(
  organizationId: string,
): Promise<AppData> {
  const orgId = organizationId;
  const snapshot = emptyCatalog();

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

  let next: AppData = { ...snapshot };
  next.roomBlocks = roomBlocks.rows;

  next.roomTypes = roomTypes.rows.map((row) => ({
    ...row.payload,
    id: row.id,
    propertyId: row.property_id,
  }));

  const publishedPropertyIds = new Set<string>();
  for (const row of properties.rows) {
    if (!isPropertyVisibleOnMarketplace(row.payload)) {
      continue;
    }
    publishedPropertyIds.add(row.id);
    next.properties = upsertById(next.properties as Identified[], {
      id: row.id,
      ...withoutAccessInstructions(row.payload),
    });
  }

  next.roomTypes = (next.roomTypes as Array<{ propertyId?: string }>).filter(
    (roomType) => publishedPropertyIds.has(String(roomType.propertyId)),
  ) as typeof next.roomTypes;

  for (const row of rooms.rows) {
    if (!publishedPropertyIds.has(row.property_id)) {
      continue;
    }
    next.rooms = upsertById(next.rooms as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  const publishedRoomIds = new Set(next.rooms.map((room) => room.id));
  next.roomBlocks = next.roomBlocks.filter((block) => {
    const record = block as Identified & { roomId?: string };
    const roomId = typeof record.roomId === "string" ? record.roomId : "";
    return publishedRoomIds.has(roomId);
  });
  next.reservations = reservations.rows.filter((row) => {
    const record = row as Identified & { roomId?: string };
    return publishedRoomIds.has(String(record.roomId ?? ""));
  });
  next.bookingHolds = bookingHolds.rows.filter((row) => {
    const record = row as Identified & { roomId?: string };
    return publishedRoomIds.has(String(record.roomId ?? ""));
  });

  const settingsPayload = settingsRows.rows[0]?.payload;
  next.settings = mergeWorkspaceSettings(settingsPayload) as unknown as Record<
    string,
    unknown
  >;

  return next;
}

/**
 * Platform-level catalog for pages with no host in the route (landing,
 * root search/booking): every organization's approved listings merged into
 * one AppData-shaped payload. Per-host settings are meaningless across
 * tenants, so settings fall back to workspace defaults; booking pricing is
 * always computed server-side from the owning host's settings.
 */
export async function buildMarketplaceCatalog(): Promise<AppData> {
  const orgs = await pool.query<{ id: string }>(
    `SELECT id FROM organizations ORDER BY slug`,
  );
  const merged = emptyCatalog();
  merged.settings = mergeWorkspaceSettings(undefined) as unknown as Record<
    string,
    unknown
  >;
  const seen = new Set<string>();
  for (const row of orgs.rows) {
    const catalog = await buildPublicCatalog(row.id);
    const collections: Array<keyof AppData> = [
      "properties",
      "roomTypes",
      "rooms",
      "roomBlocks",
      "reservations",
      "bookingHolds",
    ];
    for (const key of collections) {
      const target = merged[key] as unknown as Array<Record<string, unknown>>;
      for (const entry of catalog[key] as unknown as Array<
        Record<string, unknown>
      >) {
        const dedupeKey = `${key}:${String(entry.id ?? "")}`;
        if (seen.has(dedupeKey)) {
          continue;
        }
        seen.add(dedupeKey);
        target.push(entry);
      }
    }
  }
  return merged;
}
