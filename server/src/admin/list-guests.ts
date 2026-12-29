import {
  fetchGuestList,
  type GuestListInput,
} from "../repositories/admin-lists.js";

export async function listGuests(input: GuestListInput) {
  const { rows, total } = await fetchGuestList(input);

  const items = rows.map((row) => {
    const guest = row.guest_payload;
    const idOnFile = Boolean(
      guest.idType && guest.idNumber && guest.idSubmittedAt,
    );
    const reservationCount = Number(row.reservation_count);
    return {
      guest,
      reservations: [] as unknown[],
      activeCount: Number(row.active_count),
      completedCount: Number(row.completed_count),
      totalSpend: 0,
      lastStay: row.last_stay,
      idOnFile,
      reservationCount,
    };
  });

  return { items, total };
}
