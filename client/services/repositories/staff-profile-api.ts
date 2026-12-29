import { throwApiError } from "@/lib/api-error";
import { adminApiFetch } from "@/services/repositories/admin-fetch";
import type { StaffProfile } from "@/types/domain";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export async function httpGetStaffProfile(): Promise<StaffProfile | null> {
  const response = await adminApiFetch(`${API_BASE}/api/admin/staff-profile`);
  if (response.status === 204 || response.status === 404) {
    return null;
  }
  if (!response.ok) {
    await throwApiError(response, "Unable to load staff profile.");
  }
  return (await response.json()) as StaffProfile;
}

export async function httpUpsertStaffProfile(input: {
  firstName: string;
  lastName: string;
}): Promise<StaffProfile> {
  const response = await adminApiFetch(`${API_BASE}/api/admin/staff-profile`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    await throwApiError(response, "Unable to save staff profile.");
  }
  return (await response.json()) as StaffProfile;
}
