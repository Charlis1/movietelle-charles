import { withTransaction } from "../db/with-transaction.js";

export async function saveSubmittedRegistration(input: {
  registrationId: string;
  reservationId: string;
  token: string;
  registrationStatus: string;
  registration: Record<string, unknown>;
  submittedAt: string;
  reservationStatus: string;
  reservation: Record<string, unknown>;
  guestFields: Record<string, unknown>;
  organizationId: string;
}): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO registrations (
       id, reservation_id, token, status, payload, submitted_at, updated_at
     ) VALUES ($1, $2, $3, $4, $5::jsonb, $6::timestamptz, $7::timestamptz)
     ON CONFLICT (reservation_id) DO UPDATE SET
       token = EXCLUDED.token,
       status = EXCLUDED.status,
       payload = EXCLUDED.payload,
       submitted_at = EXCLUDED.submitted_at,
       updated_at = EXCLUDED.updated_at`,
      [
        input.registrationId,
        input.reservationId,
        input.token,
        input.registrationStatus,
        JSON.stringify(input.registration),
        input.submittedAt,
        input.submittedAt,
      ],
    );
    const updated = await client.query(
      `UPDATE reservations
     SET operational_status = $1, payload = $2::jsonb
     WHERE id = $3
       AND operational_status IN ('not_started', 'in_progress')
     RETURNING id`,
      [
        input.reservationStatus,
        JSON.stringify(input.reservation),
        input.reservationId,
      ],
    );
    if (!updated.rowCount) {
      throw new Error("RESERVATION_TRANSITION_CONFLICT");
    }
    await client.query(
      `UPDATE guests
     SET payload = payload || $1::jsonb
     WHERE id = (SELECT guest_id FROM reservations WHERE id = $2)
       AND organization_id = $3`,
      [
        JSON.stringify(input.guestFields),
        input.reservationId,
        input.organizationId,
      ],
    );
  });
}
