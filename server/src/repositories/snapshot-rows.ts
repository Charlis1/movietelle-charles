import { pool } from "../db.js";
import type { Identified } from "../snapshot/app-data.js";

type PayloadRow = { id: string; payload: Record<string, unknown> };

export type SnapshotRows = {
  properties: Array<PayloadRow>;
  roomTypes: Array<{
    id: string;
    property_id: string;
    payload: Record<string, unknown>;
  }>;
  rooms: Array<PayloadRow>;
  roomBlocks: Array<
    Identified & {
      roomId: string;
      from: string;
      to: string;
      reason: unknown;
    }
  >;
  guests: Array<PayloadRow>;
  reservations: Array<{
    id: string;
    payload: Record<string, unknown>;
    booking_status: string;
    operational_status: string;
  }>;
  registrations: Array<{ payload: Record<string, unknown> }>;
  payments: Array<PayloadRow>;
  bookingHolds: Array<PayloadRow>;
  bookingAttempts: Array<PayloadRow>;
  paymentTransactions: Array<PayloadRow>;
  tasks: Array<PayloadRow>;
  activities: Array<PayloadRow>;
  settingsRows: Array<{ payload: Record<string, unknown> }>;
};

export async function loadSnapshotRows(
  organizationId: string,
): Promise<SnapshotRows> {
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
    pool.query<SnapshotRows["roomBlocks"][number]>(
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

  return {
    properties: properties.rows,
    roomTypes: roomTypes.rows,
    rooms: rooms.rows,
    roomBlocks: roomBlocks.rows,
    guests: guests.rows,
    reservations: reservations.rows,
    registrations: registrations.rows,
    payments: payments.rows,
    bookingHolds: bookingHolds.rows,
    bookingAttempts: bookingAttempts.rows,
    paymentTransactions: paymentTransactions.rows,
    tasks: tasks.rows,
    activities: activities.rows,
    settingsRows: settingsRows.rows,
  };
}
