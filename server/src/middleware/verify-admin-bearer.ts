import type { Request, Response } from "express";
import { createRemoteJWKSet, importSPKI, jwtVerify } from "jose";
import { env } from "../env.js";
import { errorMessage } from "../http-error.js";
import { isHttpTestAuthActive } from "../http-test-auth.js";

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let httpTestPublicKey: CryptoKey | null = null;

async function httpTestPublicKeyFromEnv(): Promise<CryptoKey | null> {
  const spki = process.env.MOVIETELLE_TEST_JWT_PUBLIC_SPKI?.trim();
  if (!spki) {
    return null;
  }
  if (!httpTestPublicKey) {
    httpTestPublicKey = await importSPKI(spki, "RS256");
  }
  return httpTestPublicKey;
}

async function verifyHttpTestBearerToken(
  token: string,
): Promise<VerifiedAdminUser | null> {
  if (!adminAuthConfigured()) {
    return null;
  }
  const key = await httpTestPublicKeyFromEnv();
  if (!key) {
    return null;
  }
  try {
    const authOrigin = new URL(env.auth!.baseUrl).origin;
    const { payload } = await jwtVerify(token, key, {
      issuer: authOrigin,
      audience: authOrigin,
    });
    const userId = payload.sub;
    if (typeof userId !== "string" || !userId) {
      return null;
    }
    const email =
      typeof payload.email === "string" ? payload.email.trim() : null;
    return {
      userId,
      email,
      emailVerified: payload.emailVerified === true,
    };
  } catch {
    return null;
  }
}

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
  /** Better Auth/Neon Auth user claim; only verified emails may accept invites. */
  emailVerified: boolean;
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

  const token = header.slice("Bearer ".length);
  if (isHttpTestAuthActive()) {
    return verifyHttpTestBearerToken(token);
  }

  try {
    const authOrigin = new URL(env.auth!.baseUrl).origin;
    const { payload } = await jwtVerify(token, getJwks(), {
      issuer: authOrigin,
      audience: authOrigin,
    });
    const userId = payload.sub;
    if (typeof userId !== "string" || !userId) {
      return null;
    }
    const email =
      typeof payload.email === "string" ? payload.email.trim() : null;
    return {
      userId,
      email,
      emailVerified: payload.emailVerified === true,
    };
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
    res.status(401).json(errorMessage("Admin authentication required."));
    return null;
  }
  return admin;
}
