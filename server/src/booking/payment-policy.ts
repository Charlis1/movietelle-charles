export function isSimulatedPaymentSuccessAllowed(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (env.NODE_ENV === "production") {
    return false;
  }
  return env.ALLOW_SIMULATED_PAYMENT_SUCCESS !== "false";
}
