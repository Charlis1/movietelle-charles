import { adminApiFetch } from "@/services/repositories/admin-fetch";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export type HostMembership = {
  organizationId: string;
  slug: string;
  role: string;
  name: string;
};

export async function httpListHostMemberships(): Promise<HostMembership[]> {
  const response = await adminApiFetch(`${API_BASE}/api/admin/memberships`);
  if (!response.ok) {
    throw new Error("Unable to load host workspaces.");
  }
  const body = (await response.json()) as { memberships?: HostMembership[] };
  return body.memberships ?? [];
}
