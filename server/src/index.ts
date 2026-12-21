import "./load-env.js";
import "./env.js";
import { validateDeploymentAuth } from "./admin-auth-config.js";
import app from "./app.js";
import { startHoldExpirySweep } from "./booking/hold-expiry-sweep.js";
import { prepareDatabase } from "./db/prepare.js";
import { closeNeonClients } from "./neon-services.js";

validateDeploymentAuth();

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void closeNeonClients().finally(() => process.exit(0));
  });
}

const port = Number(process.env.PORT ?? 3001);

await prepareDatabase();

const holdSweepDisabled =
  process.env.MOVIETELLE_DISABLE_HOLD_SWEEP === "1" ||
  process.env.NODE_ENV === "test";
if (!holdSweepDisabled) {
  const intervalMs = Math.max(
    15_000,
    Number(process.env.MOVIETELLE_HOLD_SWEEP_INTERVAL_MS ?? 60_000),
  );
  startHoldExpirySweep(intervalMs);
}

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
