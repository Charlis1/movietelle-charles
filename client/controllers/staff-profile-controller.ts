import { clearAdminAccessTokenCache } from "@/services/repositories/admin-fetch";
import {
  httpGetStaffProfile,
  httpUpsertStaffProfile,
} from "@/services/repositories/staff-profile-api";

export function fetchStaffProfile() {
  return httpGetStaffProfile();
}

export function saveStaffProfile(input: {
  firstName: string;
  lastName: string;
}) {
  return httpUpsertStaffProfile(input);
}

export function clearAdminSessionCache(): void {
  clearAdminAccessTokenCache();
}
