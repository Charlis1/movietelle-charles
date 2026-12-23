import { pool } from "../db.js";

type ReleaseConditions = {
  requireRegistrationSubmitted?: boolean;
  requireIdentityReviewed?: boolean;
  requirePaymentCleared?: boolean;
  hoursBeforeArrival?: number;
};

export async function loadPropertyPayload(
  propertyId: string,
  organizationId: string,
): Promise<Record<string, unknown> | null> {
  const result = await pool.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM properties WHERE id = $1 AND organization_id = $2`,
    [propertyId, organizationId],
  );
  return result.rows[0]?.payload ?? null;
}

/**
 * Hours from `now` until check-in on the given date. Manila is a fixed UTC+8
 * offset, so the timestamp can be built without a timezone database. Returns
 * null when the date is not a calendar date.
 */
export function hoursUntilArrival(
  checkIn: string,
  checkInTime: string,
  nowMs: number,
): number | null {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(checkIn);
  if (!date) {
    return null;
  }
  const time = /^(\d{2}):(\d{2})$/.exec(checkInTime);
  const hour = time ? Number(time[1]) : 0;
  const minute = time ? Number(time[2]) : 0;
  const arrivalMs = Date.UTC(
    Number(date[1]),
    Number(date[2]) - 1,
    Number(date[3]),
    hour - 8,
    minute,
  );
  return (arrivalMs - nowMs) / 3_600_000;
}

export function evaluateAccessEligibility(input: {
  propertyPayload: Record<string, unknown>;
  reservationPayload: Record<string, unknown>;
  nowMs?: number;
}): { allowed: boolean; reasons: string[] } {
  const conditions = (input.propertyPayload.releaseConditions ??
    {}) as ReleaseConditions;
  const registrationStatus = String(
    input.reservationPayload.registrationStatus ?? "not_started",
  );
  const paymentStatus = String(
    input.reservationPayload.paymentStatus ?? "pending",
  );
  const checkIn = String(input.reservationPayload.checkIn ?? "");
  const reasons: string[] = [];

  if (
    conditions.requireRegistrationSubmitted &&
    !["submitted", "under_review", "approved"].includes(registrationStatus)
  ) {
    reasons.push("Guest registration must be submitted.");
  }
  if (conditions.requireIdentityReviewed && registrationStatus !== "approved") {
    reasons.push("Identification must be reviewed by staff.");
  }
  if (conditions.requirePaymentCleared && paymentStatus !== "paid") {
    reasons.push("Payment must be cleared.");
  }
  const hoursBeforeArrival = conditions.hoursBeforeArrival ?? 0;
  if (hoursBeforeArrival > 0 && checkIn) {
    const hours = hoursUntilArrival(
      checkIn,
      String(input.propertyPayload.checkInTime ?? ""),
      input.nowMs ?? Date.now(),
    );
    if (hours !== null && hours > hoursBeforeArrival) {
      reasons.push(
        `Access releases ${hoursBeforeArrival} hours before arrival.`,
      );
    }
  }

  return { allowed: reasons.length === 0, reasons };
}
