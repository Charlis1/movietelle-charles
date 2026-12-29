import {
  fetchGuestList,
  type GuestListInput,
} from "../repositories/admin-lists.js";

export async function listGuests(input: GuestListInput) {
  const { rows, total } = await fetchGuestList(input);

  const items = rows.map((row) => {
    const guest = row.guest_payload;
    const idOnFile = Boolean(
      typeof guest.idType === "string" &&
        guest.idType.trim() &&
        typeof guest.idNumber === "string" &&
        guest.idNumber.trim() &&
        typeof guest.idSubmittedAt === "string" &&
        guest.idSubmittedAt.trim(),
    );
    const reservationCount = Number(row.reservation_count);
    const totalSpend = Number(row.total_spend ?? 0);
    return {
      guest,
      reservations: [] as unknown[],
      activeCount: Number(row.active_count),
      completedCount: Number(row.completed_count),
      totalSpend: Number.isFinite(totalSpend) ? totalSpend : 0,
      lastStay: row.last_stay,
      idOnFile,
      reservationCount,
    };
  });

  return { items, total };
}
