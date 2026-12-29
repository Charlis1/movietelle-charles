import { findReservationByCodeAndEmailRow } from "../repositories/guest-booking-lookup.js";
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
  const row = await findReservationByCodeAndEmailRow({
    reference: normalizeReference(input.reference),
    email: normalizeEmail(input.email),
    propertyId: input.propertyId,
  });

  if (!row) {
    return { kind: "not_found" };
  }
  if (isReservationExpired(row.booking_status, row.operational_status)) {
    return { kind: "expired" };
  }
  const { notes: _internalNotes, ...safePayload } = row.payload;
  return { kind: "found", payload: safePayload };
}
