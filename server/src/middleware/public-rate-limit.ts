import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { errorMessage } from "../http-error.js";
import { envInt } from "../lib/env-int.js";

const WINDOW_MS = 15 * 60_000;

/** IPv6 visitors control a whole block, so addresses are grouped by /56. */
export function clientIpKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? "unknown", 56);
}

const shared = {
  windowMs: WINDOW_MS,
  keyGenerator: clientIpKey,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: errorMessage("Too many requests. Try again in a few minutes."),
} as const;

/** Public catalog and marketplace browse/search requests. */
export function publicBrowseRateLimit() {
  return rateLimit({
    ...shared,
    limit: () => envInt("PUBLIC_BROWSE_LIMIT_PER_IP", 240),
  });
}

/** Every step of the public checkout. */
export function bookingRateLimit() {
  return rateLimit({ ...shared, limit: 120 });
}

/** Starting a checkout holds a real room, so it gets a much lower limit. */
export function bookingBeginRateLimit() {
  return rateLimit({
    ...shared,
    limit: () => envInt("BOOKING_BEGIN_LIMIT_PER_IP", 10),
    message: errorMessage(
      "Too many booking attempts. Try again in a few minutes.",
    ),
  });
}

/** All guest check-in, check-out and booking lookup requests. */
export function guestRateLimit() {
  return rateLimit({ ...shared, limit: 300 });
}

/**
 * Wrong check-in links and booking codes answer 404. Only those count here, so
 * guests sharing one hotel connection don't use up each other's allowance.
 */
export function guestGuessRateLimit() {
  return rateLimit({
    ...shared,
    limit: 20,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (_req, res) => res.statusCode !== 404,
  });
}
