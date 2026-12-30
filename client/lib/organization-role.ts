export type OrganizationRoleKey = "owner" | "admin" | "staff";

export function formatOrganizationRole(
  role: string | null | undefined,
): string {
  switch (role) {
    case "owner":
      return "Host";
    case "admin":
      return "Manager";
    case "staff":
      return "Staff";
    default:
      return "Workspace";
  }
}
