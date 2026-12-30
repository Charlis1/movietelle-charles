import type { PoolClient } from "pg";
import { withTransaction } from "../db/with-transaction.js";
import { bookingId } from "../booking/records.js";
import { asDbTimestamp, localTimestampExpr } from "./stay-timestamps.js";

/** Serialize sweeps across API instances (booking flows use row-level updates). */
const HOLD_SWEEP_ADVISORY_LOCK_KEY = 714_932_111;

const LOCAL_TIMESTAMP_SQL =
  `${localTimestampExpr("check_in")} AS check_in, ` +
  `${localTimestampExpr("check_out")} AS check_out`;

export function isExclusionViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === "23P01"
  );
}

export async function expireStaleHoldLocks(
  client: PoolClient,
): Promise<string[]> {
  const result = await client.query<{ source_id: string }>(
    `UPDATE room_stay_locks
     SET status = 'expired'
     WHERE status = 'active'
       AND lock_kind = 'hold'
       AND expires_at IS NOT NULL
       AND expires_at <= now()
     RETURNING source_id`,
  );
  const holdIds = result.rows.map((row) => row.source_id);
  if (holdIds.length > 0) {
    await client.query(
      `UPDATE booking_holds
       SET payload = jsonb_set(payload, '{status}', '"expired"', true)
       WHERE id = ANY($1::text[])`,
      [holdIds],
    );
    await client.query(
      `UPDATE booking_attempts
       SET payload = payload || jsonb_build_object(
         'status', 'EXPIRED',
         'updatedAt', now()::text
       )
       WHERE payload->>'holdId' = ANY($1::text[])
         AND payload->>'status' = 'PENDING_PAYMENT'`,
      [holdIds],
    );
  }
  return holdIds;
}

export async function extendActiveHoldLock(
  client: PoolClient,
  holdId: string,
  newExpiresAt: string,
): Promise<boolean> {
  const updated = await client.query(
    `UPDATE room_stay_locks
     SET expires_at = GREATEST(expires_at, $2::timestamptz)
     WHERE source_id = $1
       AND lock_kind = 'hold'
       AND status = 'active'
       AND expires_at > now()
     RETURNING id`,
    [holdId, newExpiresAt],
  );
  if (!updated.rowCount) {
    return false;
  }
  await client.query(
    `UPDATE booking_holds
     SET payload = jsonb_set(payload, '{expiresAt}', to_jsonb($2::text), true)
     WHERE id = $1 AND payload->>'status' = 'active'`,
    [holdId, newExpiresAt],
  );
  return true;
}

export async function roomPassesInventorySoftChecks(
  client: PoolClient,
  roomId: string,
  checkIn: string,
  checkOut: string,
): Promise<boolean> {
  const roomResult = await client.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM rooms WHERE id = $1`,
    [roomId],
  );
  const room = roomResult.rows[0];
  if (!room) {
    return false;
  }
  if (room.payload.archived === true) {
    return false;
  }
  const status = String(room.payload.status ?? "ready");
  if (status === "blocked" || status === "maintenance") {
    return false;
  }
  const blockResult = await client.query(
    `SELECT 1
     FROM room_blocks
     WHERE room_id = $1
       AND (starts_on::timestamp AT TIME ZONE 'Asia/Manila') < $3::timestamptz
       AND (ends_on::timestamp AT TIME ZONE 'Asia/Manila') > $2::timestamptz
     LIMIT 1`,
    [roomId, asDbTimestamp(checkIn), asDbTimestamp(checkOut)],
  );
  return (blockResult.rowCount ?? 0) === 0;
}

export type HoldHolder = { emailHash: string | null; ipHash: string };

/**
 * Counts a visitor's unexpired holds. Takes a transaction lock per email and
 * IP first (always in that order), so parallel requests can't all read the
 * same count and slip past the cap.
 */
export async function countActiveHoldsForHolder(
  client: PoolClient,
  holder: HoldHolder,
): Promise<{ byEmail: number; byIp: number }> {
  const lockKeys = holder.emailHash
    ? [`email:${holder.emailHash}`, `ip:${holder.ipHash}`]
    : [`ip:${holder.ipHash}`];
  for (const key of lockKeys) {
    await client.query(
      `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
      [`booking-hold:${key}`],
    );
  }
  const result = await client.query<{ by_email: number; by_ip: number }>(
    `SELECT
       count(*) FILTER (WHERE $1::text IS NOT NULL AND holder_email_hash = $1)::int AS by_email,
       count(*) FILTER (WHERE holder_ip_hash = $2)::int AS by_ip
     FROM room_stay_locks
     WHERE status = 'active'
       AND lock_kind = 'hold'
       AND expires_at > now()
       AND (($1::text IS NOT NULL AND holder_email_hash = $1) OR holder_ip_hash = $2)`,
    [holder.emailHash, holder.ipHash],
  );
  const row = result.rows[0];
  return { byEmail: row?.by_email ?? 0, byIp: row?.by_ip ?? 0 };
}

export async function tryInsertActiveHoldLock(
  client: PoolClient,
  input: {
    roomId: string;
    checkIn: string;
    checkOut: string;
    holdId: string;
    expiresAt: string;
    holder: HoldHolder;
  },
): Promise<boolean> {
  const lockId = bookingId("rsl");
  try {
    await client.query(
      `INSERT INTO room_stay_locks (
         id, room_id, check_in, check_out, lock_kind, source_id, status, expires_at,
         holder_email_hash, holder_ip_hash
       ) VALUES ($1, $2, $3::timestamptz, $4::timestamptz, 'hold', $5, 'active', $6::timestamptz, $7, $8)`,
      [
        lockId,
        input.roomId,
        asDbTimestamp(input.checkIn),
        asDbTimestamp(input.checkOut),
        input.holdId,
        input.expiresAt,
        input.holder.emailHash,
        input.holder.ipHash,
      ],
    );
    return true;
  } catch (error) {
    if (isExclusionViolation(error)) {
      return false;
    }
    throw error;
  }
}

export async function releaseActiveHoldLock(
  client: PoolClient,
  holdId: string,
): Promise<void> {
  await client.query(
    `UPDATE room_stay_locks
     SET status = 'released'
     WHERE source_id = $1 AND lock_kind = 'hold' AND status = 'active'`,
    [holdId],
  );
}

export async function convertHoldLockToReservation(
  client: PoolClient,
  input: {
    holdId: string;
    reservationId: string;
  },
): Promise<boolean> {
  const converted = await client.query<{
    room_id: string;
    check_in: string;
    check_out: string;
  }>(
    `UPDATE room_stay_locks
     SET status = 'converted'
     WHERE source_id = $1 AND lock_kind = 'hold' AND status = 'active'
     RETURNING room_id, ${LOCAL_TIMESTAMP_SQL}`,
    [input.holdId],
  );
  if (!converted.rowCount) {
    return false;
  }
  const row = converted.rows[0]!;
  const reservationLockId = bookingId("rsl");
  try {
    await client.query(
      `INSERT INTO room_stay_locks (
         id, room_id, check_in, check_out, lock_kind, source_id, status, expires_at
       ) VALUES ($1, $2, $3::timestamptz, $4::timestamptz, 'reservation', $5, 'active', NULL)`,
      [
        reservationLockId,
        row.room_id,
        asDbTimestamp(row.check_in),
        asDbTimestamp(row.check_out),
        input.reservationId,
      ],
    );
    return true;
  } catch (error) {
    if (isExclusionViolation(error)) {
      return false;
    }
    throw error;
  }
}

export async function expireActiveHoldLock(
  client: PoolClient,
  holdId: string,
): Promise<void> {
  await client.query(
    `UPDATE room_stay_locks
     SET status = 'expired'
     WHERE source_id = $1 AND lock_kind = 'hold' AND status = 'active'`,
    [holdId],
  );
}

/**
 * Keeps the reservation's inventory lock in step with its stay row. Returns
 * false when another active hold or reservation already occupies the dates;
 * the caller must roll the surrounding transaction back.
 */
export async function syncReservationStayLock(
  client: PoolClient,
  input: {
    reservationId: string;
    roomId: string;
    checkIn: string;
    checkOut: string;
    active: boolean;
  },
): Promise<boolean> {
  if (!input.active) {
    await client.query(
      `UPDATE room_stay_locks
       SET status = 'released'
       WHERE source_id = $1
         AND lock_kind = 'reservation'
         AND status = 'active'`,
      [input.reservationId],
    );
    return true;
  }

  try {
    await client.query(
      `INSERT INTO room_stay_locks (
         id, room_id, check_in, check_out, lock_kind, source_id, status, expires_at
       ) VALUES ($1, $2, $3::timestamptz, $4::timestamptz, 'reservation', $5, 'active', NULL)
       ON CONFLICT (source_id) DO UPDATE SET
         room_id = EXCLUDED.room_id,
         check_in = EXCLUDED.check_in,
         check_out = EXCLUDED.check_out,
         lock_kind = 'reservation',
         status = 'active',
         expires_at = NULL`,
      [
        `rsl_res_${input.reservationId}`,
        input.roomId,
        asDbTimestamp(input.checkIn),
        asDbTimestamp(input.checkOut),
        input.reservationId,
      ],
    );
    return true;
  } catch (error) {
    if (isExclusionViolation(error)) {
      return false;
    }
    throw error;
  }
}

export async function runHoldExpirySweep(): Promise<string[]> {
  return withTransaction(async (client) => {
    const lock = await client.query<{ acquired: boolean }>(
      `SELECT pg_try_advisory_xact_lock($1) AS acquired`,
      [HOLD_SWEEP_ADVISORY_LOCK_KEY],
    );
    if (!lock.rows[0]?.acquired) {
      return [];
    }
    return expireStaleHoldLocks(client);
  });
}
