import type { PoolClient } from "pg";
import { pool } from "../db.js";
import { asDbTimestamp } from "./stay-timestamps.js";

export type JsonRecord = Record<string, unknown>;

type Queryable = {
  query: (
    text: string,
    params?: unknown[],
  ) => Promise<{ rowCount: number | null; rows: unknown[] }>;
};

export async function findAttemptPayloadForOrganization(
  attemptId: string,
  organizationId: string,
): Promise<JsonRecord | null> {
  const result = await pool.query<{ payload: JsonRecord }>(
    `SELECT ba.payload
     FROM booking_attempts ba
     JOIN properties p ON p.id = ba.payload->>'propertyId'
     WHERE ba.id = $1 AND p.organization_id = $2`,
    [attemptId, organizationId],
  );
  return result.rows[0]?.payload ?? null;
}

export async function findOrganizationIdForRoomType(
  roomTypeId: string,
): Promise<string | null> {
  const result = await pool.query<{ organization_id: string }>(
    `SELECT p.organization_id
     FROM room_types rt
     JOIN properties p ON p.id = rt.property_id
     WHERE rt.id = $1`,
    [roomTypeId],
  );
  return result.rows[0]?.organization_id ?? null;
}

export async function findOrganizationIdForAttempt(
  attemptId: string,
): Promise<string | null> {
  const result = await pool.query<{ organization_id: string }>(
    `SELECT p.organization_id
     FROM booking_attempts ba
     JOIN properties p ON p.id = ba.payload->>'propertyId'
     WHERE ba.id = $1`,
    [attemptId],
  );
  return result.rows[0]?.organization_id ?? null;
}

export async function findOrganizationIdForHold(
  holdId: string,
): Promise<string | null> {
  const result = await pool.query<{ organization_id: string }>(
    `SELECT p.organization_id
     FROM booking_holds bh
     JOIN properties p ON p.id = bh.payload->>'propertyId'
     WHERE bh.id = $1`,
    [holdId],
  );
  return result.rows[0]?.organization_id ?? null;
}

export async function findReservationPayloadForOrganization(
  reservationId: string,
  organizationId: string,
): Promise<JsonRecord | null> {
  const result = await pool.query<{ payload: JsonRecord }>(
    `SELECT r.payload
     FROM reservations r
     JOIN properties p ON p.id = r.property_id
     WHERE r.id = $1 AND p.organization_id = $2`,
    [reservationId, organizationId],
  );
  return result.rows[0]?.payload ?? null;
}

export async function claimAttemptForProcessing(
  attemptId: string,
  startedAt: string,
  processingToken: string,
  staleBefore: string,
): Promise<JsonRecord | null> {
  const result = await pool.query<{ payload: JsonRecord }>(
    `UPDATE booking_attempts
     SET payload = payload || jsonb_build_object(
       'paymentState', 'PROCESSING',
       'processingStartedAt', $2::text,
       'processingToken', $3::text,
       'updatedAt', $2::text
     )
     WHERE id = $1
       AND payload->>'status' = 'PENDING_PAYMENT'
       AND (
         COALESCE(payload->>'paymentState', 'PENDING') IN ('PENDING', 'FAILED')
         OR (
           payload->>'paymentState' = 'PROCESSING'
           AND COALESCE(payload->>'processingStartedAt', '') < $4
         )
       )
     RETURNING payload`,
    [attemptId, startedAt, processingToken, staleBefore],
  );
  return result.rows[0]?.payload ?? null;
}

export async function finalizeAttemptIfOwned(
  queryable: Queryable,
  attempt: JsonRecord,
  processingToken: string,
  patch: JsonRecord,
): Promise<JsonRecord | null> {
  const next = { ...attempt, ...patch };
  const result = await queryable.query(
    `UPDATE booking_attempts
     SET payload = $2::jsonb
     WHERE id = $1
       AND payload->>'processingToken' = $3
       AND payload->>'paymentState' = 'PROCESSING'
     RETURNING payload`,
    [String(attempt.id), JSON.stringify(next), processingToken],
  );
  const row = result.rows[0] as { payload: JsonRecord } | undefined;
  return row?.payload ?? null;
}

export async function lockRoomForUpdate(
  client: PoolClient,
  roomId: string,
): Promise<void> {
  await client.query(`SELECT id FROM rooms WHERE id = $1 FOR UPDATE`, [roomId]);
}

export async function upsertHoldPayload(
  client: PoolClient,
  row: JsonRecord,
): Promise<void> {
  await client.query(
    `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [row.id, JSON.stringify(row)],
  );
}

export async function upsertAttemptPayload(
  client: PoolClient,
  row: JsonRecord,
): Promise<void> {
  await client.query(
    `INSERT INTO booking_attempts (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [row.id, JSON.stringify(row)],
  );
}

export async function findChargeTransaction(
  chargeId: string,
): Promise<JsonRecord | null> {
  const result = await pool.query<{ payload: JsonRecord }>(
    `SELECT payload FROM payment_transactions WHERE id = $1`,
    [chargeId],
  );
  return result.rows[0]?.payload ?? null;
}

export async function claimChargeTransaction(
  intent: JsonRecord,
): Promise<boolean> {
  const result = await pool.query(
    `INSERT INTO payment_transactions (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO NOTHING
     RETURNING id`,
    [intent.id, JSON.stringify(intent)],
  );
  return Boolean(result.rowCount);
}

export async function patchChargeTransaction(
  chargeId: string,
  patch: JsonRecord,
): Promise<void> {
  await pool.query(
    `UPDATE payment_transactions
     SET payload = payload || $2::jsonb
     WHERE id = $1`,
    [chargeId, JSON.stringify(patch)],
  );
}

export async function upsertGuestWithMerge(
  client: PoolClient,
  row: JsonRecord,
  organizationId: string,
): Promise<void> {
  const guestId = String(row.id);
  await client.query(
    `INSERT INTO guests (id, organization_id, payload)
     VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (id) DO UPDATE
     SET payload = guests.payload || EXCLUDED.payload
     WHERE guests.organization_id = EXCLUDED.organization_id`,
    [guestId, organizationId, JSON.stringify(row)],
  );
}

export async function upsertReservationPayload(
  client: PoolClient,
  row: JsonRecord,
): Promise<void> {
  await client.query(
    `INSERT INTO reservations (
       id, token, guest_id, property_id, room_id, check_in, check_out,
       booking_status, operational_status, payload
     ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz, $8, $9, $10::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       token = EXCLUDED.token,
       check_in = EXCLUDED.check_in,
       check_out = EXCLUDED.check_out,
       booking_status = EXCLUDED.booking_status,
       operational_status = EXCLUDED.operational_status,
       payload = EXCLUDED.payload`,
    [
      row.id,
      row.token,
      row.guestId,
      row.propertyId,
      row.roomId,
      asDbTimestamp(String(row.checkIn)),
      asDbTimestamp(String(row.checkOut)),
      row.bookingStatus,
      row.operationalStatus,
      JSON.stringify(row),
    ],
  );
}

export async function upsertPaymentPayload(
  client: PoolClient,
  row: JsonRecord,
): Promise<void> {
  await client.query(
    `INSERT INTO payments (id, reservation_id, payload) VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       reservation_id = EXCLUDED.reservation_id,
       payload = EXCLUDED.payload`,
    [row.id, row.reservationId, JSON.stringify(row)],
  );
}

export async function upsertPaymentTransactionPayload(
  client: PoolClient,
  row: JsonRecord,
): Promise<void> {
  await client.query(
    `INSERT INTO payment_transactions (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [row.id, JSON.stringify(row)],
  );
}

export async function upsertActivityPayload(
  client: PoolClient,
  row: JsonRecord,
): Promise<void> {
  await client.query(
    `INSERT INTO activities (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [row.id, JSON.stringify(row)],
  );
}

export async function cancelPendingAttemptsForHold(
  client: PoolClient,
  holdId: string,
  cancelledAt: string,
): Promise<void> {
  await client.query(
    `UPDATE booking_attempts
     SET payload = payload || jsonb_build_object(
       'status', 'CANCELLED',
       'updatedAt', $2::text
     )
     WHERE payload->>'holdId' = $1
       AND payload->>'status' = 'PENDING_PAYMENT'`,
    [holdId, cancelledAt],
  );
}

export async function findConfirmationByToken(token: string): Promise<{
  reservation_id: string;
  booking_status: string;
  operational_status: string;
  reservation_payload: JsonRecord;
  guest_payload: JsonRecord;
  property_payload: JsonRecord;
  room_payload: JsonRecord;
  organization_id: string;
} | null> {
  const result = await pool.query<{
    reservation_id: string;
    booking_status: string;
    operational_status: string;
    reservation_payload: JsonRecord;
    guest_payload: JsonRecord;
    property_payload: JsonRecord;
    room_payload: JsonRecord;
    organization_id: string;
  }>(
    `SELECT
       r.id AS reservation_id,
       r.booking_status,
       r.operational_status,
       r.payload AS reservation_payload,
       g.payload AS guest_payload,
       p.payload AS property_payload,
       rm.payload AS room_payload,
       p.organization_id
     FROM reservations r
     JOIN guests g ON g.id = r.guest_id
     JOIN properties p ON p.id = r.property_id
       AND g.organization_id = p.organization_id
     JOIN rooms rm ON rm.id = r.room_id
     WHERE r.payload->>'confirmationToken' = $1`,
    [token],
  );
  return result.rows[0] ?? null;
}

export async function findLatestPaymentForReservation(
  reservationId: string,
): Promise<JsonRecord | null> {
  const result = await pool.query<{ payload: JsonRecord }>(
    `SELECT payload FROM payments
     WHERE reservation_id = $1
     ORDER BY (payload->>'paidAt') DESC NULLS LAST, id DESC
     LIMIT 1`,
    [reservationId],
  );
  return result.rows[0]?.payload ?? null;
}

export async function findSettingsPayload(
  organizationId: string,
): Promise<JsonRecord | null> {
  const result = await pool.query<{ payload: JsonRecord }>(
    `SELECT payload FROM app_settings WHERE id = $1`,
    [organizationId],
  );
  return result.rows[0]?.payload ?? null;
}
