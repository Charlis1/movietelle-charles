import { randomBytes } from "node:crypto";

interface ReservationRef {
  code?: string;
  token?: string;
  confirmationToken?: string | null;
}

export function bookingId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replaceAll("-", "").slice(0, 10)}`;
}

export function bookingReference(reservations: ReservationRef[]): string {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = `MTL-${Math.floor(10000 + Math.random() * 90000)}`;
    if (!reservations.some((item) => item.code === code)) {
      return code;
    }
  }
  return `MTL-${Date.now().toString().slice(-5)}`;
}

/** Guest links are the only credential for a stay, so use 128 random bits. */
export function guestPortalToken(): string {
  return `mv-${randomBytes(16).toString("hex")}`;
}

export function confirmationToken(reservations: ReservationRef[]): string {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const token = `cf-${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
    if (!reservations.some((item) => item.confirmationToken === token)) {
      return token;
    }
  }
  return `cf-${crypto.randomUUID().replaceAll("-", "").slice(0, 32)}`;
}
