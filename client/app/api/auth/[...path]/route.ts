import { authRoutePath } from "@/lib/auth/route-path";
import { checkAuthRouteRateLimit } from "@/lib/auth/route-rate-limit";
import { getNeonAuth } from "@/lib/auth/server";
import { finishSignIn, reserveSignIn } from "@/lib/auth/sign-in-rate-limit";
import { isValidEmail } from "@/lib/email";

function notConfigured() {
  return Response.json(
    { error: "Neon Auth is not configured." },
    { status: 503 },
  );
}

function notFound() {
  return Response.json(
    { error: { code: "NOT_FOUND", message: "Not found.", status: 404 } },
    { status: 404, headers: { "Cache-Control": "no-store" } },
  );
}

function rateLimited(retryAfterSeconds: number) {
  return Response.json(
    {
      error: {
        code: "RATE_LIMITED",
        message:
          "Too many failed sign-in attempts. Try again when the timer ends.",
        status: 429,
      },
    },
    {
      status: 429,
      headers: {
        "Cache-Control": "no-store",
        "Retry-After": String(retryAfterSeconds),
      },
    },
  );
}

function rateLimitUnavailable() {
  return Response.json(
    {
      error: {
        code: "RATE_LIMIT_UNAVAILABLE",
        message: "Sign-in protection is temporarily unavailable. Try again.",
        status: 503,
      },
    },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

type AuthRouteContext = { params: Promise<{ path: string[] }> };

const auth = getNeonAuth();
const handlers = auth?.handler();

function guarded(method: "GET" | "PUT" | "DELETE" | "PATCH") {
  return async (request: Request, context: AuthRouteContext) => {
    const handler = handlers?.[method];
    if (!handler) {
      return notConfigured();
    }
    const { path } = await context.params;
    return authRoutePath(path) ? handler(request, context) : notFound();
  };
}

export const GET = guarded("GET");

export async function POST(request: Request, context: AuthRouteContext) {
  const handler = handlers?.POST;
  if (!handler) {
    return notConfigured();
  }

  const { path } = await context.params;
  const routePath = authRoutePath(path);
  if (!routePath) {
    return notFound();
  }
  if (routePath !== "sign-in/email") {
    const isSensitiveAuthRoute =
      routePath === "sign-up/email" ||
      routePath.includes("password") ||
      routePath.includes("verification");
    if (isSensitiveAuthRoute) {
      const limit = checkAuthRouteRateLimit(request, `auth:${routePath}`, 15);
      if (!limit.allowed) {
        return rateLimited(limit.retryAfterSeconds);
      }
    }
    return handler(request, context);
  }

  const body = (await request
    .clone()
    .json()
    .catch(() => null)) as {
    email?: unknown;
  } | null;
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!isValidEmail(email)) {
    return handler(request, context);
  }

  let reservation;
  try {
    reservation = await reserveSignIn(email);
  } catch {
    return rateLimitUnavailable();
  }
  if (!reservation.allowed) {
    return rateLimited(reservation.retryAfterSeconds);
  }

  let completed = false;
  try {
    const response = await handler(request, context);
    const outcome =
      response.status === 401 ? "failure" : response.ok ? "success" : "neutral";

    let status;
    try {
      status = await finishSignIn(email, reservation, outcome);
      completed = true;
    } catch {
      completed = true;
      return outcome === "failure" ? rateLimitUnavailable() : response;
    }

    if (outcome === "failure" && status.lockedUntil) {
      return rateLimited(
        Math.max(1, Math.ceil((status.lockedUntil - Date.now()) / 1_000)),
      );
    }
    return response;
  } finally {
    if (!completed) {
      await finishSignIn(email, reservation, "neutral").catch(() => undefined);
    }
  }
}

export const PUT = guarded("PUT");
export const DELETE = guarded("DELETE");
export const PATCH = guarded("PATCH");
