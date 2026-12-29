import type { OrganizationMemberRole } from "../tenancy/membership.js";
import type { AppData, Identified } from "./app-data.js";

export function redactReservationForStaff(
  reservation: Record<string, unknown>,
): Record<string, unknown> {
  const {
    paymentSnapshot: _paymentSnapshot,
    pricingSnapshot: _pricingSnapshot,
    confirmationToken: _confirmationToken,
    ...rest
  } = reservation;
  return rest;
}

export function filterAppDataForRole(
  data: AppData,
  role: OrganizationMemberRole,
): AppData {
  if (role === "owner" || role === "admin") {
    return data;
  }
  return {
    ...data,
    payments: [],
    paymentTransactions: [],
    bookingAttempts: [],
    reservations: data.reservations.map(
      (reservation) => redactReservationForStaff(reservation) as Identified,
    ),
    activities: data.activities.filter(
      (activity) => (activity as Record<string, unknown>).type !== "payment",
    ),
  };
}
