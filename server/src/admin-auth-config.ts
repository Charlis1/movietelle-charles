import { env } from "./env.js";

/** When true, admin snapshot/staff/admin-resource routes require a valid JWT. */
export function isAdminAuthRequired(): boolean {
  const flag = process.env.ADMIN_AUTH_REQUIRED?.trim().toLowerCase();
  if (flag === "true") {
    return true;
  }
  if (flag === "false") {
    return false;
  }
  return process.env.NODE_ENV === "production";
}

export function validateDeploymentAuth(): void {
  const isProduction = process.env.NODE_ENV === "production";
  const required = isAdminAuthRequired();
  const allowOpenAdmin =
    process.env.ALLOW_UNAUTHENTICATED_ADMIN_API?.trim().toLowerCase() ===
    "true";

  if (isProduction && !required && !allowOpenAdmin) {
    console.error(
      "[movietelle] Production requires admin API protection. Set ADMIN_AUTH_REQUIRED=true with Neon Auth (see docs/PRODUCTION_AUTH.md), or set ALLOW_UNAUTHENTICATED_ADMIN_API=true only for isolated non-production environments.",
    );
    process.exit(1);
  }

  if (!required) {
    if (isProduction && allowOpenAdmin) {
      console.warn(
        "[movietelle] ALLOW_UNAUTHENTICATED_ADMIN_API=true: admin APIs accept unauthenticated requests.",
      );
    }
    return;
  }

  const baseUrl = env.auth?.baseUrl?.trim();
  const jwksUrl = env.auth?.jwksUrl?.trim();
  if (!baseUrl || !jwksUrl) {
    console.error(
      "[movietelle] ADMIN_AUTH_REQUIRED is enabled but NEON_AUTH_BASE_URL / NEON_AUTH_JWKS_URL are missing. Run `neon deploy` from server/ and copy auth URLs into server/.env.local.",
    );
    process.exit(1);
  }

  const corsOrigin = process.env.CORS_ORIGIN?.trim();
  if (isProduction && corsOrigin && corsOrigin.includes("localhost")) {
    console.warn(
      "[movietelle] CORS_ORIGIN still points at localhost while NODE_ENV=production. Set CORS_ORIGIN to your deployed Next.js origin.",
    );
  }
}
