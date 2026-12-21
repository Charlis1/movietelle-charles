import type { AppData } from "@/types/domain";
import { organizationRequestHeaders } from "@/services/http/organization-headers";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export async function httpGetPublicCatalog(): Promise<AppData> {
  const response = await fetch(`${API_BASE}/api/public/catalog`, {
    headers: organizationRequestHeaders(),
  });
  if (!response.ok) {
    throw new Error("Unable to load booking catalog.");
  }
  return (await response.json()) as AppData;
}
