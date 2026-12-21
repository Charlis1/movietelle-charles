/** Guards and helpers for MOVIETELLE_HTTP_TEST_AUTH (integration tests only). */

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === "production";
}

export function isHttpTestAuthEnvEnabled(): boolean {
  return process.env.MOVIETELLE_HTTP_TEST_AUTH === "1";
}

/** Test JWT verification is active only outside production when explicitly enabled. */
export function isHttpTestAuthActive(): boolean {
  return !isProductionRuntime() && isHttpTestAuthEnvEnabled();
}

export function validateHttpTestAuthDeployment(): void {
  if (isProductionRuntime() && isHttpTestAuthEnvEnabled()) {
    console.error(
      "[movietelle] MOVIETELLE_HTTP_TEST_AUTH cannot be enabled when NODE_ENV=production.",
    );
    process.exit(1);
  }
}
