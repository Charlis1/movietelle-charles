import { syncReservationStayLock } from "./booking-room-locks.js";
import { withTransaction } from "../db/with-transaction.js";

export async function completeReservationCheckout(input: {
  reservationId: string;
  roomId: string;
  expectedOperationalStatus: string;
  checkIn: string;
  checkOut: string;
  reservation: Record<string, unknown>;
  roomPayload: Record<string, unknown>;
}): Promise<void> {
  await withTransaction(async (client) => {
    await syncReservationStayLock(client, {
      reservationId: input.reservationId,
      roomId: input.roomId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      active: false,
    });
    const updated = await client.query(
      `UPDATE reservations
       SET operational_status = $1, payload = $2::jsonb
       WHERE id = $3 AND operational_status = $4
       RETURNING id`,
      [
        "checked_out",
        JSON.stringify(input.reservation),
        input.reservationId,
        input.expectedOperationalStatus,
      ],
    );
    if (updated.rowCount === 0) {
      throw new Error("RESERVATION_TRANSITION_CONFLICT");
    }
    await client.query(`UPDATE rooms SET payload = $1::jsonb WHERE id = $2`, [
      JSON.stringify(input.roomPayload),
      input.roomId,
    ]);
  });
}
