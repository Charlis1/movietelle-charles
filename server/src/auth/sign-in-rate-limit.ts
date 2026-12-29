import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import {
  deleteExpiredRateLimitRows,
  findRateLimitRow,
  findRateLimitStatusRow,
  finishRateLimitRow,
  insertRateLimitRow,
  reserveRateLimitRow,
  type RateLimitRow,
} from "../repositories/auth-rate-limits.js";
import { runInTransaction } from "../repositories/shared-transaction.js";

export const SIGN_IN_MAX_ATTEMPTS = 3;
export const SIGN_IN_COOLDOWN_MS = 5 * 60_000;
const ATTEMPT_WINDOW_MS = 15 * 60_000;
const RESERVATION_TTL_MS = 30_000;
const MAX_CLOCK_SKEW_MS = 60_000;

export function isAuthorizedInternalRateLimitRequest(
  timestamp: string | undefined,
  signature: string | undefined,
  body: unknown,
): boolean {
  const secret = process.env.AUTH_RATE_LIMIT_SECRET?.trim();
  if (
    !secret ||
    secret.length < 32 ||
    !timestamp ||
    !signature ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }
  const timestampMs = Number(timestamp);
  if (
    !Number.isSafeInteger(timestampMs) ||
    Math.abs(Date.now() - timestampMs) > MAX_CLOCK_SKEW_MS
  ) {
    return false;
  }
  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${JSON.stringify(body ?? null)}`)
    .digest();
  const supplied = Buffer.from(signature, "hex");
  return (
    supplied.length === expected.length && timingSafeEqual(supplied, expected)
  );
}

export type SignInRateLimitStatus = {
  lockedUntil: number | null;
  attemptsRemaining: number;
};

export type SignInReservation =
  | { allowed: true; token: string }
  | { allowed: false; retryAfterSeconds: number };

function emailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

function millis(value: Date | null): number | null {
  return value ? value.getTime() : null;
}

function statusFromRow(row: RateLimitRow | undefined, now: number) {
  const lockedUntil = millis(row?.locked_until ?? null);
  if (lockedUntil && lockedUntil > now) {
    return { lockedUntil, attemptsRemaining: 0 };
  }
  if (lockedUntil && lockedUntil <= now) {
    return { lockedUntil: null, attemptsRemaining: SIGN_IN_MAX_ATTEMPTS };
  }
  const windowStartedAt = millis(row?.window_started_at ?? null) ?? now;
  if (now - windowStartedAt >= ATTEMPT_WINDOW_MS) {
    return { lockedUntil: null, attemptsRemaining: SIGN_IN_MAX_ATTEMPTS };
  }
  return {
    lockedUntil: null,
    attemptsRemaining: Math.max(
      0,
      SIGN_IN_MAX_ATTEMPTS - (row?.failed_attempts ?? 0),
    ),
  };
}

export async function getSignInRateLimitStatus(
  email: string,
): Promise<SignInRateLimitStatus> {
  const row = await findRateLimitStatusRow(emailHash(email));
  return statusFromRow(row, Date.now());
}

export async function reserveSignIn(email: string): Promise<SignInReservation> {
  const hash = emailHash(email);
  return runInTransaction(async (client) => {
    await deleteExpiredRateLimitRows(client);
    await insertRateLimitRow(client, hash);
    const row = await findRateLimitRow(client, hash, true);
    if (!row) {
      throw new Error("Sign-in rate-limit record could not be loaded.");
    }

    const now = Date.now();
    const lockedUntil = millis(row.locked_until);
    if (lockedUntil && lockedUntil > now) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((lockedUntil - now) / 1_000)),
      };
    }

    const windowStartedAt = millis(row.window_started_at) ?? now;
    const windowExpired =
      (lockedUntil !== null && lockedUntil <= now) ||
      now - windowStartedAt >= ATTEMPT_WINDOW_MS;
    if (!windowExpired && millis(row.in_flight_until) !== null) {
      const inFlightUntil = millis(row.in_flight_until)!;
      if (inFlightUntil > now) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(
            1,
            Math.ceil((inFlightUntil - now) / 1_000),
          ),
        };
      }
    }

    const token = randomUUID();
    await reserveRateLimitRow(
      client,
      hash,
      windowExpired,
      token,
      RESERVATION_TTL_MS,
    );
    return { allowed: true, token };
  });
}

export async function finishSignIn(
  email: string,
  token: string,
  outcome: "failure" | "success" | "neutral",
): Promise<SignInRateLimitStatus> {
  const hash = emailHash(email);
  return runInTransaction(async (client) => {
    const row = await findRateLimitRow(client, hash, true);
    if (!row || row.in_flight_token !== token) {
      return statusFromRow(row, Date.now());
    }

    const now = Date.now();
    const windowStartedAt = millis(row.window_started_at) ?? now;
    const previousLockExpired =
      row.locked_until !== null && row.locked_until.getTime() <= now;
    const windowExpired =
      previousLockExpired || now - windowStartedAt >= ATTEMPT_WINDOW_MS;
    const previousFailures = windowExpired ? 0 : row.failed_attempts;
    const failures =
      outcome === "failure" ? previousFailures + 1 : previousFailures;
    const lockedUntil =
      outcome === "failure" && failures >= SIGN_IN_MAX_ATTEMPTS
        ? new Date(now + SIGN_IN_COOLDOWN_MS)
        : null;

    await finishRateLimitRow(client, {
      hash,
      outcome,
      failures,
      windowExpired,
      lockedUntil,
    });

    if (outcome === "success") {
      return { lockedUntil: null, attemptsRemaining: SIGN_IN_MAX_ATTEMPTS };
    }
    return {
      lockedUntil: lockedUntil?.getTime() ?? null,
      attemptsRemaining: lockedUntil
        ? 0
        : Math.max(0, SIGN_IN_MAX_ATTEMPTS - failures),
    };
  });
}
