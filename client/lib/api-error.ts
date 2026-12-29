function messageFromStatus(status: number, fallback: string): string {
  if (status === 401) {
    return "Sign in again to continue.";
  }
  if (status === 403) {
    return "You do not have permission for this action.";
  }
  if (status === 404) {
    return "The requested item was not found.";
  }
  if (status === 410) {
    return "This link has expired.";
  }
  if (status === 429) {
    return "Too many requests. Please wait a moment and try again.";
  }
  if (status === 409) {
    return fallback;
  }
  if (status >= 500) {
    return "The server could not complete this request. Try again shortly.";
  }
  return fallback;
}

// Some providers prefix validation messages with a field path, e.g.
// "[body.email] Invalid email address".
const FIELD_PATH_PREFIX = /^\[[^\]]+\]\s*/;

function cleanMessage(value: string): string {
  return value.trim().replace(FIELD_PATH_PREFIX, "").trim();
}

export function userFacingError(error: unknown, fallback: string): string {
  if (error instanceof TypeError) {
    return "Could not reach the API. Check that the server is running and NEXT_PUBLIC_API_URL is correct.";
  }
  if (error instanceof Error) {
    const message = cleanMessage(error.message);
    if (message) {
      return message;
    }
  }
  if (typeof error === "string" && cleanMessage(error)) {
    return cleanMessage(error);
  }
  return fallback;
}

export async function readApiErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string } | string;
    message?: string;
  } | null;
  const serverMessage =
    typeof body?.error === "string"
      ? body.error.trim()
      : (body?.error?.message?.trim() ?? body?.message?.trim());
  if (serverMessage) {
    return serverMessage;
  }
  return messageFromStatus(response.status, fallback);
}

export type ApiError = Error & { status?: number };

export async function throwApiError(
  response: Response,
  fallback: string,
): Promise<never> {
  const error = new Error(
    await readApiErrorMessage(response, fallback),
  ) as ApiError;
  error.status = response.status;
  throw error;
}

export function apiErrorStatus(error: unknown): number | undefined {
  return (error as { status?: unknown })?.status as number | undefined;
}
