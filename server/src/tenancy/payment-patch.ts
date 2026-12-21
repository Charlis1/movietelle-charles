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

  const payment = {
    ...current,
    ...patch,
    id: current.id,
    reservationId: currentReservationId,
  };
  return { ok: true, payment };
}
