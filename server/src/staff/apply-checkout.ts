import { syncReservationStayLock } from "../booking/room-stay-locks.js";
import { withTransaction } from "../db/with-transaction.js";
import type { StaffReservationRow } from "./reservation-query.js";

export async function applyStaffCheckout(row: StaffReservationRow): Promise<{
  reservation: Record<string, unknown>;
  checkOut: Record<string, unknown>;
}> {
  const completedAt = new Date().toISOString();
  const reservation = {
    ...row.reservation_payload,
    operationalStatus: "checked_out",
    lifecycleStatus: "CHECKED_OUT",
    checkedOutAt: completedAt,
  };
  const checkOut = {
    id: `cout-${row.reservation_id}-${Date.now()}`,
    reservationId: row.reservation_id,
    completedAt,
    completedBy: "Front desk · You",
    inventoryConfirmed: true,
    notes: "Departure confirmed from the operations queue.",
  };
  const roomPayload = {
    ...row.room_payload,
    status: "cleaning",
    readinessNote: "Awaiting housekeeping after guest departure",
  };

  await withTransaction(async (client) => {
    await syncReservationStayLock(client, {
      reservationId: row.reservation_id,
      roomId: row.room_id,
      checkIn: String(row.reservation_payload.checkIn ?? ""),
      checkOut: String(row.reservation_payload.checkOut ?? ""),
      active: false,
    });
    const updated = await client.query(
      `UPDATE reservations
       SET operational_status = $1, payload = $2::jsonb
       WHERE id = $3 AND operational_status = $4
       RETURNING id`,
      [
        "checked_out",
        JSON.stringify(reservation),
        row.reservation_id,
        row.operational_status,
      ],
    );
    if (updated.rowCount === 0) {
      throw new Error("RESERVATION_TRANSITION_CONFLICT");
    }
    await client.query(`UPDATE rooms SET payload = $1::jsonb WHERE id = $2`, [
      JSON.stringify(roomPayload),
      row.room_id,
    ]);
  });

  return { reservation, checkOut };
}
