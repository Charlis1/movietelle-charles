/**
 * Works out what a reservation still owes from what the guest has paid.
 * Shared by payment updates and stay edits, so both agree on the balance.
 */

export type PaymentSummary = { balance: number; paymentStatus: string };

/** Amount actually received across payments, minus anything refunded. */
export function netPaid(payments: Array<Record<string, unknown>>): number {
  return payments.reduce((sum, payment) => {
    const status = String(payment.status ?? "");
    if (status !== "paid" && status !== "partial") {
      return sum;
    }
    const amount = Number(payment.amount ?? 0);
    const refunded = Number(payment.refundedAmount ?? 0);
    return sum + Math.max(0, amount - refunded);
  }, 0);
}

/** Balance and payment status for a total, given the amount already paid. */
export function summarizePaidAmount(
  total: number,
  paid: number,
  fallbackStatus: string,
): PaymentSummary {
  const balance = Math.max(0, total - paid);
  const paymentStatus =
    balance <= 0 && total > 0
      ? "paid"
      : paid > 0
        ? "partial"
        : fallbackStatus === "refunded"
          ? "refunded"
          : "pending";
  return { balance, paymentStatus };
}

/** Balance and payment status for a total, from the reservation's payments. */
export function paymentSummary(
  total: number,
  payments: Array<Record<string, unknown>>,
  fallbackStatus: string,
): PaymentSummary {
  return summarizePaidAmount(total, netPaid(payments), fallbackStatus);
}
