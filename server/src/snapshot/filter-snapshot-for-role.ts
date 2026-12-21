import type { OrganizationMemberRole } from "../tenancy/membership.js";
import type { AppData } from "./app-data.js";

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
  };
}
