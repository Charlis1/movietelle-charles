import { organizationRequestHeaders } from "@/services/http/organization-headers";

let cachedToken: { token: string; expiresAt: number } | null = null;

export function clearAdminAccessTokenCache() {
  cachedToken = null;
}

export async function getAdminBearerToken(): Promise<string | null> {
  if (typeof window === "undefined") {
    return null;
  }

  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 30_000) {
    return cachedToken.token;
  }

  const response = await fetch("/api/admin/access-token", {
    credentials: "include",
    cache: "no-store",
  });
  if (response.status === 503) {
    return null;
  }
  if (!response.ok) {
    clearAdminAccessTokenCache();
    return null;
  }

  const body = (await response.json()) as { token?: string };
  if (!body.token) {
    return null;
  }

  cachedToken = {
    token: body.token,
    expiresAt: now + 4 * 60 * 1000,
  };
  return body.token;
}

export async function adminApiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  for (const [key, value] of Object.entries(organizationRequestHeaders())) {
    headers.set(key, value);
  }
  const token = await getAdminBearerToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
}
