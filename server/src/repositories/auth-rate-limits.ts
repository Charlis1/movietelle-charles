import type { PoolClient } from "pg";
import { pool } from "../db.js";

export type RateLimitRow = {
  failed_attempts: number;
  window_started_at: Date;
  locked_until: Date | null;
  in_flight_token: string | null;
  in_flight_until: Date | null;
};

export async function findRateLimitRow(
  client: PoolClient,
  hash: string,
  lock: boolean,
): Promise<RateLimitRow | undefined> {
  const result = await client.query<RateLimitRow>(
    `SELECT failed_attempts, window_started_at, locked_until,
            in_flight_token, in_flight_until
       FROM sign_in_rate_limits
      WHERE email_hash = $1${lock ? " FOR UPDATE" : ""}`,
    [hash],
  );
  return result.rows[0];
}

export async function findRateLimitStatusRow(
  hash: string,
): Promise<RateLimitRow | undefined> {
  const result = await pool.query<RateLimitRow>(
    `SELECT failed_attempts, window_started_at, locked_until,
            in_flight_token, in_flight_until
       FROM sign_in_rate_limits
      WHERE email_hash = $1`,
    [hash],
  );
  return result.rows[0];
}

export async function deleteExpiredRateLimitRows(
  client: PoolClient,
): Promise<void> {
  await client.query(
    `DELETE FROM sign_in_rate_limits
      WHERE updated_at < now() - interval '24 hours'
        AND (locked_until IS NULL OR locked_until <= now())
        AND (in_flight_until IS NULL OR in_flight_until <= now())`,
  );
}

export async function insertRateLimitRow(
  client: PoolClient,
  hash: string,
): Promise<void> {
  await client.query(
    `INSERT INTO sign_in_rate_limits (email_hash)
     VALUES ($1)
     ON CONFLICT (email_hash) DO NOTHING`,
    [hash],
  );
}

export async function reserveRateLimitRow(
  client: PoolClient,
  hash: string,
  windowExpired: boolean,
  token: string,
  reservationTtlMs: number,
): Promise<void> {
  await client.query(
    `UPDATE sign_in_rate_limits
        SET failed_attempts = CASE WHEN $2 THEN 0 ELSE failed_attempts END,
            window_started_at = CASE WHEN $2 THEN now() ELSE window_started_at END,
            locked_until = NULL,
            in_flight_token = $3,
            in_flight_until = now() + ($4 * interval '1 millisecond'),
            updated_at = now()
      WHERE email_hash = $1`,
    [hash, windowExpired, token, reservationTtlMs],
  );
}

export async function finishRateLimitRow(
  client: PoolClient,
  input: {
    hash: string;
    outcome: "failure" | "success" | "neutral";
    failures: number;
    windowExpired: boolean;
    lockedUntil: Date | null;
  },
): Promise<void> {
  await client.query(
    `UPDATE sign_in_rate_limits
        SET failed_attempts = CASE WHEN $2 = 'success' THEN 0 ELSE $3 END,
            window_started_at = CASE
              WHEN $2 = 'success' OR $4 THEN now()
              ELSE window_started_at
            END,
            locked_until = CASE
              WHEN $2 = 'success' THEN NULL
              ELSE $5::timestamptz
            END,
            in_flight_token = NULL,
            in_flight_until = NULL,
            updated_at = now()
      WHERE email_hash = $1`,
    [
      input.hash,
      input.outcome,
      input.failures,
      input.windowExpired,
      input.lockedUntil,
    ],
  );
}
