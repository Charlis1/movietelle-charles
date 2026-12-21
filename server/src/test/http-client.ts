export type HttpRequestOptions = {
  method?: string;
  token?: string | null;
  organizationSlug?: string | null;
  body?: unknown;
};

export async function httpJson(
  baseUrl: string,
  path: string,
  options: HttpRequestOptions = {},
): Promise<{ status: number; body: unknown }> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.organizationSlug) {
    headers["X-Organization-Slug"] = options.organizationSlug;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      body = text;
    }
  }

  return { status: response.status, body };
}
