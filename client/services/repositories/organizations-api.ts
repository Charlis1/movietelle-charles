import { throwApiError } from "@/lib/api-error";
import { adminApiFetch } from "@/services/repositories/admin-fetch";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export type CreateHostOrganizationInput = {
  slug: string;
  name: string;
  tagline?: string;
  listed?: boolean;
};

export type CreatedHostOrganization = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
};

export async function httpCreateHostOrganization(
  input: CreateHostOrganizationInput,
): Promise<CreatedHostOrganization> {
  const response = await adminApiFetch(`${API_BASE}/api/admin/organizations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    await throwApiError(response, "Unable to create this host workspace.");
  }
  const body = (await response.json()) as {
    organization: CreatedHostOrganization;
  };
  return body.organization;
}
