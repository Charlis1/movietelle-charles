const ALLOWED_PAYMENT_STATUSES = new Set([
  "paid",
  "partial",
  "pending",
  "overdue",
  "refunded",
]);

const ALLOWED_PAYMENT_METHODS = new Set([
  "GCash",
  "Maya",
  "Bank transfer",
  "Card",
  "Cash",
]);

const PATCHABLE_PAYMENT_KEYS = new Set([
  "amount",
  "method",
  "status",
  "paidAt",
  "reference",
  "refundedAmount",
]);

export function mergePaymentPatch(
  current: Record<string, unknown>,
  patch: Record<string, unknown>,
):
  | { ok: true; payment: Record<string, unknown> }
  | { ok: false; message: string } {
  const currentReservationId = current.reservationId;
  if (
    patch.reservationId !== undefined &&
    patch.reservationId !== currentReservationId
  ) {
    return {
      ok: false,
      message: "Payment reservation cannot be reassigned.",
    };
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (PATCHABLE_PAYMENT_KEYS.has(key)) {
      sanitized[key] = value;
    }
  }

  if (
    sanitized.status !== undefined &&
    (typeof sanitized.status !== "string" ||
      !ALLOWED_PAYMENT_STATUSES.has(sanitized.status))
  ) {
    return {
      ok: false,
      message:
        "Payment status must be paid, partial, pending, overdue, or refunded.",
    };
  }

  if (
    sanitized.method !== undefined &&
    (typeof sanitized.method !== "string" ||
      !ALLOWED_PAYMENT_METHODS.has(sanitized.method))
  ) {
    return {
      ok: false,
      message:
        "Payment method must be GCash, Maya, Bank transfer, Card, or Cash.",
    };
  }

  const nextAmount =
    sanitized.amount !== undefined ? sanitized.amount : current.amount;
  if (
    nextAmount !== undefined &&
    (typeof nextAmount !== "number" ||
      !Number.isFinite(nextAmount) ||
      nextAmount < 0 ||
      nextAmount > 100_000_000)
  ) {
    return {
      ok: false,
      message: "Payment amount must be a non-negative number.",
    };
  }

  const nextRefunded =
    sanitized.refundedAmount !== undefined
      ? sanitized.refundedAmount
      : (current.refundedAmount ?? 0);
  if (
    nextRefunded !== undefined &&
    (typeof nextRefunded !== "number" ||
      !Number.isFinite(nextRefunded) ||
      nextRefunded < 0)
  ) {
    return {
      ok: false,
      message: "Refunded amount must be a non-negative number.",
    };
  }

  if (
    typeof nextAmount === "number" &&
    typeof nextRefunded === "number" &&
    nextRefunded > nextAmount
  ) {
    return {
      ok: false,
      message: "Refunded amount cannot exceed payment amount.",
    };
  }

  if (
    sanitized.reference !== undefined &&
    (typeof sanitized.reference !== "string" ||
      sanitized.reference.length > 160)
  ) {
    return {
      ok: false,
      message: "Payment reference must be under 160 characters.",
    };
  }

  if (
    sanitized.paidAt !== undefined &&
    sanitized.paidAt !== null &&
    (typeof sanitized.paidAt !== "string" || sanitized.paidAt.length > 64)
  ) {
    return {
      ok: false,
      message: "Invalid payment date.",
    };
  }

  const payment = {
    ...current,
    ...sanitized,
    id: current.id,
    reservationId: currentReservationId,
  };
  return { ok: true, payment };
}
