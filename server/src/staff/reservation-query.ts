import { pool } from "../db.js";

export type StaffReservationRow = {
  reservation_id: string;
  reservation_token: string;
  reservation_payload: Record<string, unknown>;
  booking_status: string;
  operational_status: string;
  registration_id: string | null;
  registration_status: string | null;
  registration_payload: Record<string, unknown> | null;
  room_id: string;
  room_payload: Record<string, unknown>;
};

export async function loadStaffReservation(
  reservationId: string,
  organizationId: string,
): Promise<StaffReservationRow | null> {
  const result = await pool.query<StaffReservationRow>(
    `SELECT
       r.id AS reservation_id,
       r.token AS reservation_token,
       r.payload AS reservation_payload,
       r.booking_status,
       r.operational_status,
       reg.id AS registration_id,
       reg.status AS registration_status,
       reg.payload AS registration_payload,
       rm.id AS room_id,
       rm.payload AS room_payload
     FROM reservations r
     JOIN properties p ON p.id = r.property_id
     JOIN rooms rm ON rm.id = r.room_id
     LEFT JOIN registrations reg ON reg.reservation_id = r.id
     WHERE r.id = $1 AND p.organization_id = $2`,
    [reservationId, organizationId],
  );
  return result.rows[0] ?? null;
}
