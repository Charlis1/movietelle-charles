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

/** Stricter limit for presigned ID document upload URL generation. */
export function guestUploadRateLimit() {
  return rateLimit({
    ...shared,
    limit: () => envInt("GUEST_UPLOAD_LIMIT_PER_IP", 15),
    message: errorMessage(
      "Too many upload requests. Try again in a few minutes.",
    ),
  });
}

/** HitPay payment request creation, lookup, and webhook endpoints. */
export function hitpayRateLimit() {
  return rateLimit({
    ...shared,
    limit: () => envInt("HITPAY_LIMIT_PER_IP", 60),
  });
}

/** Authenticated admin, staff, and snapshot endpoints. */
export function adminApiRateLimit() {
  return rateLimit({
    ...shared,
    limit: () => envInt("ADMIN_API_LIMIT_PER_IP", 600),
  });
}

/** Neon diagnostics endpoints. */
export function neonDiagnosticsRateLimit() {
  return rateLimit({
    ...shared,
    limit: () => envInt("NEON_DIAGNOSTICS_LIMIT_PER_IP", 30),
  });
}

/** Per-user rate limit for organization creation. */
export function adminOrgCreateRateLimit() {
  return rateLimit({
    windowMs: 60 * 60_000,
    keyGenerator: (req) => req.adminUser?.userId ?? clientIpKey(req),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    limit: () => envInt("ADMIN_ORG_CREATE_LIMIT_PER_HOUR", 10),
    message: errorMessage(
      "Too many host workspaces created recently. Try again later.",
    ),
  });
}
