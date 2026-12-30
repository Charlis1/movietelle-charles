import { pool } from "../db.js";
import { withTransaction } from "../db/with-transaction.js";
import {
  expireStaleHoldLocks,
  roomPassesInventorySoftChecks,
  syncReservationStayLock,
} from "./booking-room-locks.js";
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

export async function selectReservationPayloadInOrganization(
  reservationId: string,
  organizationId: string,
): Promise<Record<string, unknown> | null> {
  const result = await pool.query<{
    id: string;
    booking_status: string;
    operational_status: string;
    payload: Record<string, unknown>;
  }>(
    `SELECT r.id, r.booking_status, r.operational_status, r.payload
     FROM reservations r
     JOIN properties p ON p.id = r.property_id
     WHERE r.id = $1 AND p.organization_id = $2`,
    [reservationId, organizationId],
  );
  const row = result.rows[0];
  if (!row) return null;
  const payload = asRecord(row.payload);
  return {
    ...payload,
    id: row.id,
    bookingStatus: payload.bookingStatus ?? row.booking_status,
    operationalStatus: payload.operationalStatus ?? row.operational_status,
  };
}

export async function selectPaymentsForReservation(
  reservationId: string,
): Promise<Record<string, unknown>[]> {
  const result = await pool.query<{
    id: string;
    payload: Record<string, unknown>;
  }>(`SELECT id, payload FROM payments WHERE reservation_id = $1`, [
    reservationId,
  ]);
  return result.rows.map((row) => ({ ...asRecord(row.payload), id: row.id }));
}

export async function selectPaymentPayloadInOrganization(
  paymentId: string,
  organizationId: string,
): Promise<Record<string, unknown> | null> {
  const result = await pool.query<{
    id: string;
    payload: Record<string, unknown>;
  }>(
    `SELECT pay.id, pay.payload
     FROM payments pay
     JOIN reservations r ON r.id = pay.reservation_id
     JOIN properties p ON p.id = r.property_id
     WHERE pay.id = $1 AND p.organization_id = $2`,
    [paymentId, organizationId],
  );
  const row = result.rows[0];
  return row ? { ...asRecord(row.payload), id: row.id } : null;
}

export async function selectTaskPayloadInOrganization(
  taskId: string,
  organizationId: string,
): Promise<Record<string, unknown> | null> {
  const result = await pool.query<{
    id: string;
    payload: Record<string, unknown>;
  }>(
    `SELECT t.id, t.payload
     FROM staff_tasks t
     JOIN rooms rm ON rm.id = t.payload->>'roomId'
     JOIN properties p ON p.id = rm.property_id
     WHERE t.id = $1 AND p.organization_id = $2`,
    [taskId, organizationId],
  );
  const row = result.rows[0];
  return row ? { ...asRecord(row.payload), id: row.id } : null;
}

export async function selectSettingsPayload(
  organizationId: string,
): Promise<Record<string, unknown>> {
  const result = await pool.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM app_settings WHERE id = $1`,
    [organizationId],
  );
  return asRecord(result.rows[0]?.payload);
}

export interface ManualBookingRoomContext {
  roomId: string;
  propertyId: string;
  room: Record<string, unknown>;
  property: Record<string, unknown>;
  roomType: Record<string, unknown> | null;
  settings: Record<string, unknown> | undefined;
  existingRefs: Array<{ code?: string; confirmationToken?: string | null }>;
}

export interface ManualBookingRecords {
  guest: Record<string, unknown>;
  reservation: Record<string, unknown>;
  payment: Record<string, unknown> | null;
  transaction: Record<string, unknown> | null;
  activity: Record<string, unknown>;
}

export type InsertManualReservationResult =
  | { ok: true; records: ManualBookingRecords }
  | { ok: false; status: 400 | 404 | 409; message: string };

class ManualBookingAbortError extends Error {
  status: 400 | 404 | 409;
  constructor(status: 400 | 404 | 409, message: string) {
    super(message);
    this.status = status;
  }
}

export async function insertManualReservationTransaction(input: {
  organizationId: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  build: (
    ctx: ManualBookingRoomContext,
  ) =>
    | { ok: true; records: ManualBookingRecords }
    | { ok: false; status: 400 | 409; message: string };
}): Promise<InsertManualReservationResult> {
  try {
    const records = await withTransaction(async (client) => {
      await expireStaleHoldLocks(client);

      const roomRow = await client.query<{
        id: string;
        property_id: string;
        room_payload: Record<string, unknown>;
        property_payload: Record<string, unknown>;
        room_type_payload: Record<string, unknown> | null;
        settings_payload: Record<string, unknown> | null;
      }>(
        `SELECT r.id,
                r.property_id,
                r.payload AS room_payload,
                p.payload AS property_payload,
                rt.payload AS room_type_payload,
                s.payload AS settings_payload
         FROM rooms r
         JOIN properties p ON p.id = r.property_id
         LEFT JOIN room_types rt ON rt.id = r.payload->>'roomTypeId'
         LEFT JOIN app_settings s ON s.id = p.organization_id
         WHERE r.id = $1 AND p.organization_id = $2`,
        [input.roomId, input.organizationId],
      );
      const row = roomRow.rows[0];
      if (!row) {
        throw new ManualBookingAbortError(
          404,
          "Room not found in this host workspace.",
        );
      }

      const passesSoft = await roomPassesInventorySoftChecks(
        client,
        input.roomId,
        input.checkIn,
        input.checkOut,
      );
      if (!passesSoft) {
        throw new ManualBookingAbortError(
          409,
          "This room is blocked, under maintenance, or has a date block overlapping the selected stay.",
        );
      }

      const refsResult = await client.query<{
        code: string | null;
        confirmation_token: string | null;
      }>(
        `SELECT r.payload->>'code' AS code,
                r.payload->>'confirmationToken' AS confirmation_token
         FROM reservations r
         JOIN properties p ON p.id = r.property_id
         WHERE p.organization_id = $1`,
        [input.organizationId],
      );

      const built = input.build({
        roomId: row.id,
        propertyId: row.property_id,
        room: {
          ...asRecord(row.room_payload),
          id: row.id,
          propertyId: row.property_id,
        },
        property: { ...asRecord(row.property_payload), id: row.property_id },
        roomType: row.room_type_payload
          ? asRecord(row.room_type_payload)
          : null,
        settings: row.settings_payload ?? undefined,
        existingRefs: refsResult.rows.map((item) => ({
          code: item.code ?? undefined,
          confirmationToken: item.confirmation_token,
        })),
      });
      if (!built.ok) {
        throw new ManualBookingAbortError(built.status, built.message);
      }

      const { guest, reservation, payment, transaction, activity } =
        built.records;
      const guestId = String(guest.id);
      const reservationId = String(reservation.id);
      const token = String(reservation.token);

      await client.query(
        `INSERT INTO guests (id, organization_id, payload)
         VALUES ($1, $2, $3::jsonb)`,
        [guestId, input.organizationId, JSON.stringify(guest)],
      );

      await client.query(
        `INSERT INTO reservations (
           id, token, guest_id, property_id, room_id, check_in, check_out,
           booking_status, operational_status, payload
         ) VALUES ($1, $2, $3, $4, $5, $6::date, $7::date, $8, $9, $10::jsonb)`,
        [
          reservationId,
          token,
          guestId,
          row.property_id,
          row.id,
          input.checkIn,
          input.checkOut,
          String(reservation.bookingStatus ?? "confirmed"),
          String(reservation.operationalStatus ?? "not_started"),
          JSON.stringify(reservation),
        ],
      );

      const locked = await syncReservationStayLock(client, {
        reservationId,
        roomId: row.id,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        active: true,
      });
      if (!locked) {
        throw new ManualBookingAbortError(
          409,
          "This room is already booked or held for the selected dates.",
        );
      }

      if (payment && typeof payment.id === "string") {
        await client.query(
          `INSERT INTO payments (id, reservation_id, payload)
           VALUES ($1, $2, $3::jsonb)`,
          [payment.id, reservationId, JSON.stringify(payment)],
        );
      }
      if (transaction && typeof transaction.id === "string") {
        await client.query(
          `INSERT INTO payment_transactions (id, payload)
           VALUES ($1, $2::jsonb)`,
          [transaction.id, JSON.stringify(transaction)],
        );
      }
      if (typeof activity.id === "string") {
        await client.query(
          `INSERT INTO activities (id, payload)
           VALUES ($1, $2::jsonb)`,
          [activity.id, JSON.stringify(activity)],
        );
      }

      return built.records;
    });
    return { ok: true, records };
  } catch (error) {
    if (error instanceof ManualBookingAbortError) {
      return { ok: false, status: error.status, message: error.message };
    }
    throw error;
  }
}

export type DeleteResourceResult =
  | { kind: "deleted" }
  | { kind: "not_found" }
  | { kind: "conflict"; message: string };

export async function deleteRoomInOrganization(input: {
  roomId: string;
  organizationId: string;
}): Promise<DeleteResourceResult> {
  return withTransaction(async (client) => {
    await expireStaleHoldLocks(client);
    const owned = await client.query<{ id: string }>(
      `SELECT r.id
       FROM rooms r
       JOIN properties p ON p.id = r.property_id
       WHERE r.id = $1 AND p.organization_id = $2`,
      [input.roomId, input.organizationId],
    );
    if (!owned.rowCount) {
      return { kind: "not_found" };
    }

    const reservations = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM reservations WHERE room_id = $1`,
      [input.roomId],
    );
    if ((reservations.rows[0]?.count ?? 0) > 0) {
      return {
        kind: "conflict",
        message:
          "This room has reservation records and cannot be deleted. Set its status to blocked instead.",
      };
    }

    const activeHolds = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count
       FROM room_stay_locks
       WHERE room_id = $1
         AND lock_kind = 'hold'
         AND status = 'active'
         AND expires_at > now()`,
      [input.roomId],
    );
    if ((activeHolds.rows[0]?.count ?? 0) > 0) {
      return {
        kind: "conflict",
        message:
          "This room has an active guest checkout hold. Try again after the hold expires.",
      };
    }

    await client.query(`DELETE FROM room_blocks WHERE room_id = $1`, [
      input.roomId,
    ]);
    await client.query(
      `DELETE FROM staff_tasks WHERE payload->>'roomId' = $1`,
      [input.roomId],
    );
    await client.query(`DELETE FROM rooms WHERE id = $1`, [input.roomId]);
    return { kind: "deleted" };
  });
}

export async function deleteRoomTypeInOrganization(input: {
  roomTypeId: string;
  organizationId: string;
}): Promise<DeleteResourceResult> {
  return withTransaction(async (client) => {
    const owned = await client.query<{ id: string; property_id: string }>(
      `SELECT rt.id, rt.property_id
       FROM room_types rt
       JOIN properties p ON p.id = rt.property_id
       WHERE rt.id = $1 AND p.organization_id = $2`,
      [input.roomTypeId, input.organizationId],
    );
    const row = owned.rows[0];
    if (!row) {
      return { kind: "not_found" };
    }

    const inUse = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count
       FROM rooms
       WHERE property_id = $1 AND payload->>'roomTypeId' = $2`,
      [row.property_id, input.roomTypeId],
    );
    const count = inUse.rows[0]?.count ?? 0;
    if (count > 0) {
      return {
        kind: "conflict",
        message: `Reassign or delete the ${count} ${count === 1 ? "room" : "rooms"} in this category before deleting it.`,
      };
    }

    await client.query(`DELETE FROM room_types WHERE id = $1`, [
      input.roomTypeId,
    ]);
    return { kind: "deleted" };
  });
}

export async function deletePropertyInOrganization(input: {
  propertyId: string;
  organizationId: string;
}): Promise<DeleteResourceResult> {
  return withTransaction(async (client) => {
    await expireStaleHoldLocks(client);
    const owned = await client.query<{ id: string }>(
      `SELECT id FROM properties WHERE id = $1 AND organization_id = $2`,
      [input.propertyId, input.organizationId],
    );
    if (!owned.rowCount) {
      return { kind: "not_found" };
    }

    const reservations = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM reservations WHERE property_id = $1`,
      [input.propertyId],
    );
    if ((reservations.rows[0]?.count ?? 0) > 0) {
      return {
        kind: "conflict",
        message: "This property has reservation records and cannot be deleted.",
      };
    }

    const activeHolds = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count
       FROM room_stay_locks rsl
       JOIN rooms r ON r.id = rsl.room_id
       WHERE r.property_id = $1
         AND rsl.lock_kind = 'hold'
         AND rsl.status = 'active'
         AND rsl.expires_at > now()`,
      [input.propertyId],
    );
    if ((activeHolds.rows[0]?.count ?? 0) > 0) {
      return {
        kind: "conflict",
        message:
          "A room in this property has an active guest checkout hold. Try again after it expires.",
      };
    }

    await client.query(
      `DELETE FROM room_blocks
       WHERE room_id IN (SELECT id FROM rooms WHERE property_id = $1)`,
      [input.propertyId],
    );
    await client.query(
      `DELETE FROM staff_tasks
       WHERE payload->>'roomId' IN (SELECT id FROM rooms WHERE property_id = $1)`,
      [input.propertyId],
    );
    await client.query(`DELETE FROM rooms WHERE property_id = $1`, [
      input.propertyId,
    ]);
    await client.query(`DELETE FROM room_types WHERE property_id = $1`, [
      input.propertyId,
    ]);
    await client.query(
      `DELETE FROM properties WHERE id = $1 AND organization_id = $2`,
      [input.propertyId, input.organizationId],
    );
    return { kind: "deleted" };
  });
}
