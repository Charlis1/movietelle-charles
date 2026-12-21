import { withTransaction } from "../db/with-transaction.js";
import { expireStaleHoldLocks } from "./room-stay-locks.js";

/** Serialize sweeps across API instances (booking flows use row-level updates). */
const HOLD_SWEEP_ADVISORY_LOCK_KEY = 714_932_111;

export async function runHoldExpirySweep(): Promise<string[]> {
  return withTransaction(async (client) => {
    const lock = await client.query<{ acquired: boolean }>(
      `SELECT pg_try_advisory_xact_lock($1) AS acquired`,
      [HOLD_SWEEP_ADVISORY_LOCK_KEY],
    );
    if (!lock.rows[0]?.acquired) {
      return [];
    }
    return expireStaleHoldLocks(client);
  });
}

function sweepHoldExpiryTick(): void {
  void runHoldExpirySweep().catch((error) => {
    console.error("hold expiry sweep failed", error);
  });
}

export function startHoldExpirySweep(intervalMs: number): () => void {
  const timer = setInterval(sweepHoldExpiryTick, intervalMs);
  timer.unref?.();
  sweepHoldExpiryTick();
  return () => clearInterval(timer);
}
