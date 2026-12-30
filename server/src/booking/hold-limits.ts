import { createHash } from "node:crypto";
import type { HoldHolder } from "../repositories/booking-room-locks.js";
import { envInt } from "../lib/env-int.js";

const MAX_ACTIVE_HOLDS_PER_EMAIL = 2;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function holdHolder(email: string, ipKey: string): HoldHolder {
  const normalizedEmail = email.trim().toLowerCase();
  return {
    emailHash: normalizedEmail ? sha256(normalizedEmail) : null,
    ipHash: sha256(ipKey),
  };
}

export function holdLimitReached(active: {
  byEmail: number;
  byIp: number;
}): boolean {
  return (
    active.byEmail >= MAX_ACTIVE_HOLDS_PER_EMAIL ||
    active.byIp >= envInt("BOOKING_MAX_HOLDS_PER_IP", 2)
  );
}
