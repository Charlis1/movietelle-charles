import { createHmac, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import {
  finishSignIn,
  getSignInRateLimitStatus,
  reserveSignIn,
} from "../auth/sign-in-rate-limit.js";

export const internalAuthRateLimitRouter = Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_CLOCK_SKEW_MS = 60_000;

function isAuthorizedRequest(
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

internalAuthRateLimitRouter.post(
  "/sign-in",
  asyncRoute(async (req, res) => {
    if (!process.env.AUTH_RATE_LIMIT_SECRET?.trim()) {
      return res.status(503).json({
        error: { message: "Shared sign-in rate limiting is not configured." },
      });
    }
    if (
      !isAuthorizedRequest(
        req.header("x-auth-rate-limit-timestamp"),
        req.header("x-auth-rate-limit-signature"),
        req.body,
      )
    ) {
      return res.status(401).json({ error: { message: "Unauthorized." } });
    }

    const body =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const action = body.action;
    const email = typeof body.email === "string" ? body.email.trim() : "";
    if (!EMAIL_PATTERN.test(email) || email.length > 320) {
      return res.status(400).json({
        error: { message: "Enter a valid email address." },
      });
    }

    if (action === "status") {
      return res.json(await getSignInRateLimitStatus(email));
    }
    if (action === "reserve") {
      return res.json(await reserveSignIn(email));
    }
    if (action === "finish") {
      const token = typeof body.token === "string" ? body.token : "";
      const outcome = body.outcome;
      if (
        !token ||
        (outcome !== "failure" &&
          outcome !== "success" &&
          outcome !== "neutral")
      ) {
        return res.status(400).json({
          error: { message: "Invalid sign-in rate-limit operation." },
        });
      }
      return res.json(await finishSignIn(email, token, outcome));
    }
    return res.status(400).json({
      error: { message: "Invalid sign-in rate-limit operation." },
    });
  }),
);
