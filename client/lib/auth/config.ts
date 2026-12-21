export function isNeonAuthConfigured(): boolean {
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
  const secret = process.env.NEON_AUTH_COOKIE_SECRET?.trim();
  return Boolean(baseUrl && secret && secret.length >= 32);
}

export function requireNeonAuthConfigured(): void {
  if (!isNeonAuthConfigured()) {
    throw new Error(
      "Neon Auth is required. Set NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET (32+ chars) in client/.env.local.",
    );
  }
}

export const neonAuthPublicRoutes = [
  "/",
  "/explore",
  "/explore/search",
  "/become-a-host",
  "/hosts",
  "/properties",
  "/book",
  "/booking",
  "/search",
  "/check-in",
  "/check-out",
  "/qr",
] as const;
