import { organizationRequestHeaders } from "@/services/repositories/organization-headers";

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
    // A redirect here means "not signed in" (e.g. to the sign-in page); do not
    // follow it, or the HTML page arrives as a 200 that is not JSON.
    redirect: "manual",
  });
  if (response.status === 503) {
    return null;
  }
  if (!response.ok) {
    clearAdminAccessTokenCache();
    return null;
  }

  const body = (await response.json().catch(() => null)) as {
    token?: string;
  } | null;
  if (!body?.token) {
    return null;
  }

  cachedToken = {
    token: body.token,
    expiresAt: now + 4 * 60 * 1000,
  };
  return body.token;
}

async function fetchWithAuth(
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

export async function adminApiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetchWithAuth(input, init);
  // A cached token can outlive its server-side validity. Drop it and retry
  // once so a 401 does not wedge every admin request until the cache expires.
  // A Request object may have a consumed body, so only retry safe inputs.
  if (response.status === 401 && !(input instanceof Request)) {
    clearAdminAccessTokenCache();
    return fetchWithAuth(input, init);
  }
  return response;
}
