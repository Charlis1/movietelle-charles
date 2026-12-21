import type { Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../env.js";

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks() {
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(env.auth.jwksUrl));
  }
  return jwks;
}

export type VerifiedAdminUser = {
  userId: string;
  email: string | null;
};

export async function verifyAdminBearer(
  req: Request,
  res: Response,
): Promise<VerifiedAdminUser | null> {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Admin authentication required." });
    return null;
  }

  try {
    const authOrigin = new URL(env.auth.baseUrl).origin;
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
      res.status(401).json({ error: "Invalid or expired admin token." });
      return null;
    }
    const email =
      typeof payload.email === "string" ? payload.email.trim() : null;
    return { userId, email };
  } catch {
    res.status(401).json({ error: "Invalid or expired admin token." });
    return null;
  }
}
