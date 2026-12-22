import { pool } from "../db.js";
import { mergeWorkspaceSettings } from "../settings/workspace-defaults.js";
import { type AppData, type Identified, upsertById } from "./app-data.js";

function emptySnapshot(): AppData {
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

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function buildAppSnapshot(
  organizationId: string,
): Promise<AppData> {
  const snapshot = emptySnapshot();
  const orgId = organizationId;

  const [
    properties,
    roomTypes,
    rooms,
    roomBlocks,
    guests,
    reservations,
    registrations,
    payments,
    bookingHolds,
    bookingAttempts,
    paymentTransactions,
    tasks,
    activities,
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
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      `SELECT r.id, r.payload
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
       ORDER BY rb.starts_on, rb.id`,
      [orgId],
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      `SELECT DISTINCT g.id, g.payload
       FROM guests g
       JOIN reservations r ON r.guest_id = g.id
       JOIN properties p ON p.id = r.property_id
       WHERE p.organization_id = $1
         AND g.organization_id = $1`,
      [orgId],
    ),
    pool.query<{
      id: string;
      payload: Record<string, unknown>;
      booking_status: string;
      operational_status: string;
    }>(
      `SELECT r.id, r.payload, r.booking_status, r.operational_status
       FROM reservations r
       JOIN properties p ON p.id = r.property_id
       WHERE p.organization_id = $1`,
      [orgId],
    ),
    pool.query<{ payload: Record<string, unknown> }>(
      `SELECT reg.payload
       FROM registrations reg
       JOIN reservations r ON r.id = reg.reservation_id
       JOIN properties p ON p.id = r.property_id
       WHERE p.organization_id = $1`,
      [orgId],
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      `SELECT pay.id, pay.payload
       FROM payments pay
       JOIN reservations r ON r.id = pay.reservation_id
       JOIN properties p ON p.id = r.property_id
       WHERE p.organization_id = $1`,
      [orgId],
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      `SELECT bh.id, bh.payload
       FROM booking_holds bh
       WHERE EXISTS (
         SELECT 1 FROM properties p
         WHERE p.organization_id = $1
           AND p.id = bh.payload->>'propertyId'
       )`,
      [orgId],
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      `SELECT ba.id, ba.payload
       FROM booking_attempts ba
       WHERE EXISTS (
         SELECT 1 FROM properties p
         WHERE p.organization_id = $1
           AND p.id = ba.payload->>'propertyId'
       )`,
      [orgId],
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      `SELECT pt.id, pt.payload
       FROM payment_transactions pt
       WHERE EXISTS (
         SELECT 1 FROM booking_attempts ba
         JOIN properties p ON p.id = ba.payload->>'propertyId'
         WHERE p.organization_id = $1
           AND ba.id = pt.payload->>'attemptId'
       )
       OR EXISTS (
         SELECT 1 FROM reservations r
         JOIN properties p ON p.id = r.property_id
         WHERE p.organization_id = $1
           AND r.id = pt.payload->>'reservationId'
       )`,
      [orgId],
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      `SELECT st.id, st.payload
       FROM staff_tasks st
       WHERE EXISTS (
         SELECT 1 FROM rooms r
         JOIN properties p ON p.id = r.property_id
         WHERE p.organization_id = $1
           AND r.id = st.payload->>'roomId'
       )`,
      [orgId],
    ),
    pool.query<{ id: string; payload: Record<string, unknown> }>(
      `SELECT a.id, a.payload
       FROM activities a
       WHERE EXISTS (
         SELECT 1 FROM reservations r
         JOIN properties p ON p.id = r.property_id
         WHERE p.organization_id = $1
           AND r.id = a.payload->>'reservationId'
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

  for (const row of properties.rows) {
    next.properties = upsertById(next.properties as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of rooms.rows) {
    next.rooms = upsertById(next.rooms as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of guests.rows) {
    next.guests = upsertById(next.guests as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of reservations.rows) {
    const payload = asRecord(row.payload);
    const merged = {
      ...payload,
      id: row.id,
      bookingStatus: payload.bookingStatus ?? row.booking_status,
      operationalStatus: payload.operationalStatus ?? row.operational_status,
    };
    next.reservations = upsertById(
      next.reservations as Identified[],
      merged as Identified,
    );
  }

  for (const row of registrations.rows) {
    const payload = asRecord(row.payload);
    const id = typeof payload.id === "string" ? payload.id : null;
    if (!id) {
      continue;
    }
    next.registrations = upsertById(
      next.registrations as Identified[],
      {
        id,
        ...payload,
      } as Identified,
    );
  }

  for (const row of payments.rows) {
    next.payments = upsertById(next.payments as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of bookingHolds.rows) {
    next.bookingHolds = upsertById(next.bookingHolds as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of bookingAttempts.rows) {
    next.bookingAttempts = upsertById(next.bookingAttempts as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of paymentTransactions.rows) {
    next.paymentTransactions = upsertById(
      next.paymentTransactions as Identified[],
      { id: row.id, ...row.payload },
    );
  }

  for (const row of tasks.rows) {
    next.tasks = upsertById(next.tasks as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  for (const row of activities.rows) {
    next.activities = upsertById(next.activities as Identified[], {
      id: row.id,
      ...row.payload,
    });
  }

  const settingsPayload = settingsRows.rows[0]?.payload;
  next.settings = mergeWorkspaceSettings(
    settingsPayload && typeof settingsPayload === "object"
      ? asRecord(settingsPayload)
      : undefined,
  ) as AppData["settings"];

  return next;
}
