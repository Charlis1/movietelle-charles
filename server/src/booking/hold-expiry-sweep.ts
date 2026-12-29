import { runHoldExpirySweep } from "../repositories/booking-room-locks.js";

export { runHoldExpirySweep };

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
