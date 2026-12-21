import { env } from "./env.js";
import { validateHttpTestAuthDeployment } from "./http-test-auth.js";

export function validateDeploymentAuth(): void {
  validateHttpTestAuthDeployment();
  const baseUrl = env.auth?.baseUrl?.trim();
  const jwksUrl = env.auth?.jwksUrl?.trim();
  if (!baseUrl || !jwksUrl) {
    console.error(
      "[movietelle] Neon Auth is required. Run `neon deploy` from server/ and ensure NEON_AUTH_BASE_URL / NEON_AUTH_JWKS_URL are in server/.env.local (see docs/PRODUCTION_AUTH.md).",
    );
    process.exit(1);
  }

  const isProduction = process.env.NODE_ENV === "production";
  const corsOrigin = process.env.CORS_ORIGIN?.trim();
  if (isProduction && corsOrigin && corsOrigin.includes("localhost")) {
    console.warn(
      "[movietelle] CORS_ORIGIN still points at localhost while NODE_ENV=production. Set CORS_ORIGIN to your deployed Next.js origin.",
    );
  }
}
