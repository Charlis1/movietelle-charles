import { pool } from "../db.js";
import { withTransaction } from "../db/with-transaction.js";
import { asRecord } from "../lib/unknown.js";

export async function upsertGuestRow(input: {
  id: string;
  organizationId: string;
  payload: Record<string, unknown>;
}): Promise<boolean> {
  const result = await pool.query(
    `INSERT INTO guests (id, organization_id, payload)
     VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
     WHERE guests.organization_id = EXCLUDED.organization_id`,
    [input.id, input.organizationId, JSON.stringify(input.payload)],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function selectPropertyPayload(input: {
  id: string;
  organizationId: string;
}): Promise<Record<string, unknown>> {
  const existing = await pool.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM properties WHERE id = $1 AND organization_id = $2`,
    [input.id, input.organizationId],
  );
  return asRecord(existing.rows[0]?.payload);
}

export async function upsertPropertyRow(input: {
  id: string;
  organizationId: string;
  payload: Record<string, unknown>;
}): Promise<boolean> {
  const result = await pool.query(
    `INSERT INTO properties (id, organization_id, payload) VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
     WHERE properties.organization_id = EXCLUDED.organization_id`,
    [input.id, input.organizationId, JSON.stringify(input.payload)],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function upsertRoomTypeRow(input: {
  id: string;
  propertyId: string;
  organizationId: string;
  payload: Record<string, unknown>;
}): Promise<boolean> {
  const result = await pool.query(
    `INSERT INTO room_types (id, property_id, payload)
     SELECT $1, p.id, $3::jsonb FROM properties p
     WHERE p.id = $2 AND p.organization_id = $4
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
     WHERE room_types.property_id = EXCLUDED.property_id`,
    [
      input.id,
      input.propertyId,
      JSON.stringify(input.payload),
      input.organizationId,
    ],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function upsertRoomRow(input: {
  id: string;
  propertyId: string;
  roomTypeId: unknown;
  organizationId: string;
  payload: Record<string, unknown>;
}): Promise<boolean> {
  const result = await pool.query(
    `INSERT INTO rooms (id, property_id, payload)
     SELECT $1, rt.property_id, $3::jsonb FROM room_types rt
     JOIN properties p ON p.id = rt.property_id
     WHERE rt.id = $4 AND rt.property_id = $2 AND p.organization_id = $5
     ON CONFLICT (id) DO UPDATE SET
       property_id = EXCLUDED.property_id,
       payload = EXCLUDED.payload
     WHERE rooms.property_id = EXCLUDED.property_id`,
    [
      input.id,
      input.propertyId,
      JSON.stringify(input.payload),
      input.roomTypeId,
      input.organizationId,
    ],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function persistPaymentUpdate(input: {
  paymentId: string;
  reservationId: unknown;
  payment: Record<string, unknown>;
  reservation: Record<string, unknown> | null;
  transaction?: Record<string, unknown> | null;
  organizationId: string;
}): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO payments (id, reservation_id, payload) VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       reservation_id = EXCLUDED.reservation_id,
       payload = EXCLUDED.payload`,
      [
        input.paymentId,
        typeof input.reservationId === "string" ? input.reservationId : null,
        JSON.stringify(input.payment),
      ],
    );
    if (input.transaction && typeof input.transaction.id === "string") {
      await client.query(
        `INSERT INTO payment_transactions (id, payload) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [input.transaction.id, JSON.stringify(input.transaction)],
      );
    }
    if (input.reservation && typeof input.reservation.id === "string") {
      // Patch only paymentStatus and balance so concurrent staff check-in/out
      // transitions on the reservation JSONB are never overwritten.
      await client.query(
        `UPDATE reservations r
         SET payload = r.payload || jsonb_build_object(
           'paymentStatus', $1::text,
           'balance', $2::numeric
         )
         FROM properties p
         WHERE r.id = $3
           AND p.id = r.property_id
           AND p.organization_id = $4`,
        [
          String(input.reservation.paymentStatus ?? "pending"),
          Number(input.reservation.balance ?? 0),
          input.reservation.id,
          input.organizationId,
        ],
      );
    }
  });
}

export async function updateRoomReadinessInOrganization(input: {
  roomId: string;
  organizationId: string;
  status: string;
  readinessNote?: string;
}): Promise<Record<string, unknown> | null> {
  const patch: Record<string, unknown> = { status: input.status };
  if (input.readinessNote !== undefined) {
    patch.readinessNote = input.readinessNote;
  }
  const result = await pool.query<{ payload: Record<string, unknown> }>(
    `UPDATE rooms r
     SET payload = r.payload || $3::jsonb
     FROM properties p
     WHERE r.id = $1
       AND p.id = r.property_id
       AND p.organization_id = $2
     RETURNING r.payload`,
    [input.roomId, input.organizationId, JSON.stringify(patch)],
  );
  const payload = result.rows[0]?.payload;
  return payload ? { ...payload, id: input.roomId } : null;
}

export async function upsertTaskRow(input: {
  id: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  await pool.query(
    `INSERT INTO staff_tasks (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [input.id, JSON.stringify(input.payload)],
  );
}

export async function upsertSettingsRow(input: {
  organizationId: string;
  settings: Record<string, unknown>;
}): Promise<void> {
  await pool.query(
    `INSERT INTO app_settings (id, payload) VALUES ($1, $2::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [input.organizationId, JSON.stringify(input.settings)],
  );
}
