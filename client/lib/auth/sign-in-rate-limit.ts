import "server-only";
import { createHmac, createHash, randomUUID } from "node:crypto";

export const SIGN_IN_MAX_ATTEMPTS = 3;
export const SIGN_IN_COOLDOWN_MS = 5 * 60_000;
const ATTEMPT_WINDOW_MS = 15 * 60_000;
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") ||
  "http://localhost:3001";

type AttemptRecord = {
  failures: number;
  windowStartedAt: number;
  lockedUntil: number;
  inFlightToken: string | null;
  inFlightUntil: number;
};

type LocalRateLimitStore = {
  attempts: Map<string, AttemptRecord>;
};

type RateLimitGlobal = typeof globalThis & {
  movietelleSignInRateLimitStore?: LocalRateLimitStore;
};

const globalStore = globalThis as RateLimitGlobal;
const localStore = (globalStore.movietelleSignInRateLimitStore ??= {
  attempts: new Map(),
});

export type SignInRateLimitStatus = {
  lockedUntil: number | null;
  attemptsRemaining: number;
};

export type SignInReservation =
  | { allowed: true; token: string; storage: "shared" | "development" }
  | { allowed: false; retryAfterSeconds: number };

type Operation = "status" | "reserve" | "finish";
type Outcome = "failure" | "success" | "neutral";

type RequestPayload = {
  action: Operation;
  email: string;
  token?: string;
  outcome?: Outcome;
};

function normalizedEmail(email: string): string {
  return email.trim().toLowerCase();
}

function keyFor(email: string): string {
  return createHash("sha256").update(normalizedEmail(email)).digest("hex");
}

function localStatus(email: string, now = Date.now()): SignInRateLimitStatus {
  const key = keyFor(email);
  const record = localStore.attempts.get(key);
  if (!record) {
    return { lockedUntil: null, attemptsRemaining: SIGN_IN_MAX_ATTEMPTS };
  }
  if (record.lockedUntil > now) {
    return { lockedUntil: record.lockedUntil, attemptsRemaining: 0 };
  }
  if (
    (record.lockedUntil > 0 && record.lockedUntil <= now) ||
    now - record.windowStartedAt >= ATTEMPT_WINDOW_MS
  ) {
    localStore.attempts.delete(key);
    return { lockedUntil: null, attemptsRemaining: SIGN_IN_MAX_ATTEMPTS };
  }
  return {
    lockedUntil: null,
    attemptsRemaining: Math.max(0, SIGN_IN_MAX_ATTEMPTS - record.failures),
  };
}

function localReserve(email: string): SignInReservation {
  const now = Date.now();
  const key = keyFor(email);
  const status = localStatus(email, now);
  if (status.lockedUntil) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((status.lockedUntil - now) / 1_000),
      ),
    };
  }
  const current = localStore.attempts.get(key);
  if (current?.inFlightUntil && current.inFlightUntil > now) {
    return { allowed: false, retryAfterSeconds: 1 };
  }
  const token = randomUUID();
  localStore.attempts.set(key, {
    failures: current?.failures ?? 0,
    windowStartedAt: current?.windowStartedAt ?? now,
    lockedUntil: 0,
    inFlightToken: token,
    inFlightUntil: now + 30_000,
  });
  return { allowed: true, token, storage: "development" };
}

function localFinish(
  email: string,
  token: string,
  outcome: Outcome,
): SignInRateLimitStatus {
  const key = keyFor(email);
  const now = Date.now();
  const record = localStore.attempts.get(key);
  if (!record || record.inFlightToken !== token) {
    return localStatus(email, now);
  }
  if (outcome === "success") {
    localStore.attempts.delete(key);
    return { lockedUntil: null, attemptsRemaining: SIGN_IN_MAX_ATTEMPTS };
  }
  const windowExpired = now - record.windowStartedAt >= ATTEMPT_WINDOW_MS;
  const failures =
    (windowExpired ? 0 : record.failures) + Number(outcome === "failure");
  const lockedUntil =
    outcome === "failure" && failures >= SIGN_IN_MAX_ATTEMPTS
      ? now + SIGN_IN_COOLDOWN_MS
      : 0;
  localStore.attempts.set(key, {
    failures,
    windowStartedAt: windowExpired ? now : record.windowStartedAt,
    lockedUntil,
    inFlightToken: null,
    inFlightUntil: 0,
  });
  return {
    lockedUntil: lockedUntil || null,
    attemptsRemaining: lockedUntil
      ? 0
      : Math.max(0, SIGN_IN_MAX_ATTEMPTS - failures),
  };
}

async function callSharedStore<T>(payload: RequestPayload): Promise<T> {
  const secret = process.env.AUTH_RATE_LIMIT_SECRET?.trim();
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV !== "production") {
      throw new Error("Shared limiter secret is not configured.");
    }
    throw new Error("Sign-in rate-limit storage is not configured.");
  }

  const body = JSON.stringify(payload);
  const timestamp = String(Date.now());
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
  const response = await fetch(
    `${API_BASE_URL}/api/internal/auth-rate-limit/sign-in`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-auth-rate-limit-timestamp": timestamp,
        "x-auth-rate-limit-signature": signature,
      },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    },
  );
  if (!response.ok) {
    throw new Error("Shared sign-in rate-limit storage is unavailable.");
  }
  return (await response.json()) as T;
}

function canUseDevelopmentFallback(error: unknown): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    error instanceof Error &&
    error.message === "Shared limiter secret is not configured."
  );
}

export async function getSignInRateLimitStatus(
  email: string,
): Promise<SignInRateLimitStatus> {
  try {
    return await callSharedStore<SignInRateLimitStatus>({
      action: "status",
      email,
    });
  } catch (error) {
    if (canUseDevelopmentFallback(error)) {
      return localStatus(email);
    }
    throw error;
  }
}

export async function reserveSignIn(email: string): Promise<SignInReservation> {
  try {
    return await callSharedStore<SignInReservation>({
      action: "reserve",
      email,
    });
  } catch (error) {
    if (canUseDevelopmentFallback(error)) {
      return localReserve(email);
    }
    throw error;
  }
}

export async function finishSignIn(
  email: string,
  reservation: SignInReservation & { allowed: true },
  outcome: Outcome,
): Promise<SignInRateLimitStatus> {
  if (reservation.storage === "development") {
    return localFinish(email, reservation.token, outcome);
  }
  return callSharedStore<SignInRateLimitStatus>({
    action: "finish",
    email,
    token: reservation.token,
    outcome,
  });
}
