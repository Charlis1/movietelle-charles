import { pool } from "../db.js";

export type CheckInRow = {
  reservation_id: string;
  organization_id: string;
  reservation_payload: Record<string, unknown>;
  guest_payload: unknown;
  property_payload: Record<string, unknown>;
  room_payload: unknown;
  room_id: string;
  booking_status: string;
  operational_status: string;
  registration_payload: Record<string, unknown> | null;
};

export async function loadCheckInRow(
  token: string,
): Promise<CheckInRow | null> {
  const result = await pool.query<CheckInRow>(
    `SELECT
       r.id AS reservation_id,
       p.organization_id AS organization_id,
       r.payload AS reservation_payload,
       g.payload AS guest_payload,
       p.payload AS property_payload,
       rm.payload AS room_payload,
       r.room_id AS room_id,
       r.booking_status,
       r.operational_status,
       reg.payload AS registration_payload
     FROM reservations r
     JOIN guests g ON g.id = r.guest_id
     JOIN properties p ON p.id = r.property_id
       AND g.organization_id = p.organization_id
     JOIN rooms rm ON rm.id = r.room_id
     LEFT JOIN registrations reg ON reg.reservation_id = r.id
     WHERE r.token = $1`,
    [token],
  );
  return result.rows[0] ?? null;
}
