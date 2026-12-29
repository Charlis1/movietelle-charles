import {
  fetchReservationList,
  type ReservationListInput,
} from "../repositories/admin-lists.js";

export async function listReservations(input: ReservationListInput) {
  const { rows, total } = await fetchReservationList(input);

  const items = rows.map((row) => ({
    reservation: row.reservation_payload,
    guest: row.guest_payload,
    property: row.property_payload,
    room: row.room_payload,
    registration: row.registration_payload ?? undefined,
  }));

  return { items, total };
}
