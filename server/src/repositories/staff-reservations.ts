import { pool } from "../db.js";
import { withTransaction } from "../db/with-transaction.js";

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

export class ReservationTransitionConflict extends Error {}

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

export async function saveReservationAndRegistration(input: {
  row: StaffReservationRow;
  reservation: Record<string, unknown>;
  operationalStatus: string;
  registration?: Record<string, unknown> | null;
  registrationStatusToSet?: string;
  expectedRegistrationStatus?: string;
}): Promise<void> {
  await withTransaction(async (client) => {
    // Optimistic guard: only apply the transition if the row is still in the
    // state this request loaded. Concurrent desk actions otherwise overwrite
    // each other.
    const updated = await client.query(
      `UPDATE reservations
       SET operational_status = $1, payload = $2::jsonb
       WHERE id = $3 AND operational_status = $4
       RETURNING id`,
      [
        input.operationalStatus,
        JSON.stringify(input.reservation),
        input.row.reservation_id,
        input.row.operational_status,
      ],
    );
    if (updated.rowCount === 0) {
      throw new ReservationTransitionConflict();
    }
    if (input.registration && input.row.registration_id) {
      const registration = await client.query(
        `UPDATE registrations
         SET status = $1, payload = $2::jsonb, updated_at = now()
         WHERE id = $3 AND status = $4
         RETURNING id`,
        [
          input.registrationStatusToSet ?? "submitted",
          JSON.stringify(input.registration),
          input.row.registration_id,
          input.expectedRegistrationStatus ?? "not_started",
        ],
      );
      if (registration.rowCount === 0) {
        throw new ReservationTransitionConflict();
      }
    }
  });
}

export async function saveConfirmArrival(input: {
  row: StaffReservationRow;
  operationalStatus: string;
  reservation: Record<string, unknown>;
  roomPayload: Record<string, unknown>;
}): Promise<void> {
  await withTransaction(async (client) => {
    const updated = await client.query(
      `UPDATE reservations
       SET operational_status = $1, payload = $2::jsonb
       WHERE id = $3 AND operational_status = $4
       RETURNING id`,
      [
        input.operationalStatus,
        JSON.stringify(input.reservation),
        input.row.reservation_id,
        input.row.operational_status,
      ],
    );
    if (updated.rowCount === 0) {
      throw new ReservationTransitionConflict();
    }
    await client.query(
      `UPDATE rooms
       SET payload = payload || jsonb_build_object(
         'status', $1::text,
         'readinessNote', $2::text
       )
       WHERE id = $3`,
      [
        String(input.roomPayload.status ?? "occupied"),
        String(input.roomPayload.readinessNote ?? "Guest in house"),
        input.row.room_id,
      ],
    );
  });
}
