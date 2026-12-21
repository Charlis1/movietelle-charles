export function isPlatformAdminUser(userId: string): boolean {
  const raw = process.env.PLATFORM_ADMIN_USER_IDS?.trim();
  if (!raw) {
    return false;
  }
  return raw
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .includes(userId);
}
