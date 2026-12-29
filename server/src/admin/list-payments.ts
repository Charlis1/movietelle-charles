import {
  fetchPaymentList,
  type PaymentListInput,
} from "../repositories/admin-lists.js";

export async function listPayments(input: PaymentListInput) {
  const { rows, total } = await fetchPaymentList(input);

  const items = rows.map((row) => {
    const reservation = row.reservation_payload ?? undefined;
    return {
      payment: row.payment_payload,
      reservation,
      guest: row.guest_payload ?? undefined,
      property: row.property_payload ?? undefined,
      code:
        (reservation?.code as string | undefined) ??
        (row.reservation_payload?.code as string | undefined) ??
        "—",
    };
  });

  return { items, total };
}
