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
  if (status === 409) {
    return fallback;
  }
  if (status >= 500) {
    return "The server could not complete this request. Try again shortly.";
  }
  return fallback;
}

export function userFacingError(error: unknown, fallback: string): string {
  if (error instanceof TypeError) {
    return "Could not reach the API. Check that the server is running and NEXT_PUBLIC_API_URL is correct.";
  }
  if (error instanceof Error) {
    const message = error.message.trim();
    if (message) {
      return message;
    }
  }
  if (typeof error === "string" && error.trim()) {
    return error.trim();
  }
  return fallback;
}

export async function readApiErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string };
  } | null;
  const serverMessage = body?.error?.message?.trim();
  if (serverMessage) {
    return serverMessage;
  }
  return messageFromStatus(response.status, fallback);
}

export async function throwApiError(
  response: Response,
  fallback: string,
): Promise<never> {
  throw new Error(await readApiErrorMessage(response, fallback));
}
