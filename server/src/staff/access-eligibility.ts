import { pool } from "../db.js";
import { calendarDaysUntil } from "../lib/dates.js";

type ReleaseConditions = {
  requireRegistrationSubmitted?: boolean;
  requireIdentityReviewed?: boolean;
  requirePaymentCleared?: boolean;
  hoursBeforeArrival?: number;
};

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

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

export function evaluateAccessEligibility(input: {
  propertyPayload: Record<string, unknown>;
  reservationPayload: Record<string, unknown>;
  today?: string;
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
  const today = input.today ?? todayISO();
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
  if ((conditions.hoursBeforeArrival ?? 0) > 0 && checkIn) {
    const hoursUntilArrival = calendarDaysUntil(today, checkIn) * 24;
    if (hoursUntilArrival > (conditions.hoursBeforeArrival ?? 0)) {
      reasons.push(
        `Access releases ${conditions.hoursBeforeArrival} hours before arrival.`,
      );
    }
  }

  return { allowed: reasons.length === 0, reasons };
}
