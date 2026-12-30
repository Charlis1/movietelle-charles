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
  const result = await pool.query<{ snapshot: SnapshotRows }>(
    `WITH org_props AS (
       SELECT id, payload
       FROM properties
       WHERE organization_id = $1
     ),
     org_rooms AS (
       SELECT r.id, r.property_id, r.payload
       FROM rooms r
       JOIN org_props p ON p.id = r.property_id
     ),
     org_res AS (
       SELECT r.id, r.guest_id, r.property_id, r.room_id, r.booking_status, r.operational_status, r.payload
       FROM reservations r
       JOIN org_props p ON p.id = r.property_id
     )
     SELECT json_build_object(
       'properties', COALESCE((
         SELECT json_agg(json_build_object('id', p.id, 'payload', p.payload))
         FROM org_props p
       ), '[]'::json),
       'roomTypes', COALESCE((
         SELECT json_agg(
           json_build_object('id', rt.id, 'property_id', rt.property_id, 'payload', rt.payload)
           ORDER BY rt.id
         )
         FROM room_types rt
         JOIN org_props p ON p.id = rt.property_id
       ), '[]'::json),
       'rooms', COALESCE((
         SELECT json_agg(json_build_object('id', r.id, 'payload', r.payload))
         FROM org_rooms r
       ), '[]'::json),
       'roomBlocks', COALESCE((
         SELECT json_agg(
           json_build_object(
             'id', rb.id,
             'roomId', rb.room_id,
             'from', rb.starts_on::text,
             'to', rb.ends_on::text,
             'reason', rb.reason
           )
           ORDER BY rb.starts_on, rb.id
         )
         FROM room_blocks rb
         JOIN org_rooms r ON r.id = rb.room_id
       ), '[]'::json),
       'guests', COALESCE((
         SELECT json_agg(json_build_object('id', g.id, 'payload', g.payload))
         FROM (
           SELECT DISTINCT g.id, g.payload
           FROM guests g
           JOIN org_res r ON r.guest_id = g.id
           WHERE g.organization_id = $1
         ) g
       ), '[]'::json),
       'reservations', COALESCE((
         SELECT json_agg(
           json_build_object(
             'id', r.id,
             'payload', r.payload,
             'booking_status', r.booking_status,
             'operational_status', r.operational_status
           )
         )
         FROM org_res r
       ), '[]'::json),
       'registrations', COALESCE((
         SELECT json_agg(json_build_object('payload', reg.payload))
         FROM registrations reg
         JOIN org_res r ON r.id = reg.reservation_id
       ), '[]'::json),
       'payments', COALESCE((
         SELECT json_agg(json_build_object('id', pay.id, 'payload', pay.payload))
         FROM payments pay
         JOIN org_res r ON r.id = pay.reservation_id
       ), '[]'::json),
       'bookingHolds', COALESCE((
         SELECT json_agg(json_build_object('id', bh.id, 'payload', bh.payload))
         FROM booking_holds bh
         WHERE EXISTS (SELECT 1 FROM org_props p WHERE p.id = bh.payload->>'propertyId')
       ), '[]'::json),
       'bookingAttempts', COALESCE((
         SELECT json_agg(json_build_object('id', ba.id, 'payload', ba.payload))
         FROM booking_attempts ba
         WHERE EXISTS (SELECT 1 FROM org_props p WHERE p.id = ba.payload->>'propertyId')
       ), '[]'::json),
       'paymentTransactions', COALESCE((
         SELECT json_agg(json_build_object('id', pt.id, 'payload', pt.payload))
         FROM payment_transactions pt
         WHERE EXISTS (
           SELECT 1 FROM booking_attempts ba
           JOIN org_props p ON p.id = ba.payload->>'propertyId'
           WHERE ba.id = pt.payload->>'attemptId'
         )
         OR EXISTS (
           SELECT 1 FROM org_res r
           WHERE r.id = pt.payload->>'reservationId'
         )
       ), '[]'::json),
       'tasks', COALESCE((
         SELECT json_agg(json_build_object('id', st.id, 'payload', st.payload))
         FROM staff_tasks st
         WHERE EXISTS (SELECT 1 FROM org_rooms r WHERE r.id = st.payload->>'roomId')
       ), '[]'::json),
       'activities', COALESCE((
         SELECT json_agg(json_build_object('id', a.id, 'payload', a.payload))
         FROM activities a
         WHERE EXISTS (SELECT 1 FROM org_res r WHERE r.id = a.payload->>'reservationId')
       ), '[]'::json),
       'settingsRows', COALESCE((
         SELECT json_agg(json_build_object('payload', s.payload))
         FROM app_settings s
         WHERE s.id = $1
       ), '[]'::json)
     ) AS snapshot`,
    [organizationId],
  );

  const snapshot = result.rows[0]?.snapshot;
  if (!snapshot) {
    return {
      properties: [],
      roomTypes: [],
      rooms: [],
      roomBlocks: [],
      guests: [],
      reservations: [],
      registrations: [],
      payments: [],
      bookingHolds: [],
      bookingAttempts: [],
      paymentTransactions: [],
      tasks: [],
      activities: [],
      settingsRows: [],
    };
  }
  return snapshot;
}
