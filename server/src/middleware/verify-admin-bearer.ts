import type { Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../env.js";

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function adminAuthConfigured(): boolean {
  return Boolean(env.auth?.baseUrl?.trim() && env.auth?.jwksUrl?.trim());
}

function getJwks() {
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(env.auth!.jwksUrl));
  }
  return jwks;
}

export type VerifiedAdminUser = {
  userId: string;
  email: string | null;
};

/** Verifies Bearer JWT when present; does not send error responses. */
export async function tryVerifyAdminBearer(
  req: Request,
): Promise<VerifiedAdminUser | null> {
  if (!adminAuthConfigured()) {
    return null;
  }

  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return null;
  }

  try {
    const authOrigin = new URL(env.auth!.baseUrl).origin;
    const { payload } = await jwtVerify(
      header.slice("Bearer ".length),
      getJwks(),
      {
        issuer: authOrigin,
        audience: authOrigin,
      },
    );
    const userId = payload.sub;
    if (typeof userId !== "string" || !userId) {
      return null;
    }
    const email =
      typeof payload.email === "string" ? payload.email.trim() : null;
    return { userId, email };
  } catch {
    return null;
  }
}

export async function verifyAdminBearer(
  req: Request,
  res: Response,
): Promise<VerifiedAdminUser | null> {
  const admin = await tryVerifyAdminBearer(req);
  if (!admin) {
    res.status(401).json({ error: "Admin authentication required." });
    return null;
  }
  return admin;
}
