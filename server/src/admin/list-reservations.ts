import {
  fetchReservationList,
  type ReservationListInput,
} from "../repositories/admin-lists.js";
import { redactReservationForStaff } from "../snapshot/filter-snapshot-for-role.js";
import type { OrganizationMemberRole } from "../tenancy/membership.js";

export async function listReservations(
  input: ReservationListInput & { role?: OrganizationMemberRole },
) {
  const { rows, total } = await fetchReservationList(input);
  const isStaff = input.role === "staff";

  const items = rows.map((row) => ({
    reservation: isStaff
      ? redactReservationForStaff(row.reservation_payload)
      : row.reservation_payload,
    guest: row.guest_payload,
    property: row.property_payload,
    room: row.room_payload,
    registration: row.registration_payload ?? undefined,
  }));

  return { items, total };
}
