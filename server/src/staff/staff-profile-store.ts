import {
  loadStaffProfilePayload,
  saveStaffProfile,
  type StaffProfilePayload,
} from "../repositories/staff-profiles.js";

export type { StaffProfilePayload };

export async function getStaffProfile(
  userId: string,
): Promise<StaffProfilePayload | null> {
  const payload = await loadStaffProfilePayload(userId);
  if (!payload) {
    return null;
  }
  const { firstName, lastName, email } = payload;
  if (
    typeof firstName !== "string" ||
    typeof lastName !== "string" ||
    typeof email !== "string"
  ) {
    return null;
  }
  return { firstName, lastName, email };
}

export async function upsertStaffProfile(input: {
  userId: string;
  payload: StaffProfilePayload;
}): Promise<StaffProfilePayload> {
  return saveStaffProfile(input);
}
