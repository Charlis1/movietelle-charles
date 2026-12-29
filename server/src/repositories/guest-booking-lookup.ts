import { pool } from "../db.js";

export type ReservationLookupRow = {
  payload: Record<string, unknown>;
  booking_status: string;
  operational_status: string;
};

export async function findReservationByCodeAndEmailRow(input: {
  reference: string;
  email: string;
  propertyId?: string;
}): Promise<ReservationLookupRow | null> {
  const result = await pool.query<ReservationLookupRow>(
    `SELECT r.payload, r.booking_status, r.operational_status
     FROM reservations r
     JOIN guests g ON g.id = r.guest_id
     JOIN properties p ON p.id = r.property_id
       AND g.organization_id = p.organization_id
     WHERE lower(r.payload->>'code') = $1
       AND lower(g.payload->>'email') = $2
       AND ($3::text IS NULL OR r.property_id = $3)`,
    [input.reference, input.email, input.propertyId ?? null],
  );
  return result.rows[0] ?? null;
}
