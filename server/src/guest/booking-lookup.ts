import { pool } from "../db.js";
import { isReservationExpired } from "./booking-errors.js";

export type BookingLookupResult =
  | { kind: "found"; payload: Record<string, unknown> }
  | { kind: "not_found" }
  | { kind: "expired" };

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeReference(reference: string): string {
  return reference.trim().toLowerCase();
}

export async function findReservationByCodeAndEmail(input: {
  reference: string;
  email: string;
  propertyId?: string;
}): Promise<BookingLookupResult> {
  const result = await pool.query<{
    payload: Record<string, unknown>;
    booking_status: string;
    operational_status: string;
  }>(
    `SELECT r.payload, r.booking_status, r.operational_status
     FROM reservations r
     JOIN guests g ON g.id = r.guest_id
     JOIN properties p ON p.id = r.property_id
       AND g.organization_id = p.organization_id
     WHERE lower(r.payload->>'code') = $1
       AND lower(g.payload->>'email') = $2
       AND ($3::text IS NULL OR r.property_id = $3)`,
    [
      normalizeReference(input.reference),
      normalizeEmail(input.email),
      input.propertyId ?? null,
    ],
  );

  const row = result.rows[0];
  if (!row) {
    return { kind: "not_found" };
  }
  if (isReservationExpired(row.booking_status, row.operational_status)) {
    return { kind: "expired" };
  }
  return { kind: "found", payload: row.payload };
}
