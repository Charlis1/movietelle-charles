import { checkAuthRouteRateLimit } from "@/lib/auth/route-rate-limit";
import { getSignInRateLimitStatus } from "@/lib/auth/sign-in-rate-limit";
import { isValidEmail } from "@/lib/email";

export async function POST(request: Request) {
  const limit = checkAuthRouteRateLimit(request, "sign-in-rate-limit", 30);
  if (!limit.allowed) {
    return Response.json(
      {
        error: {
          code: "RATE_LIMITED",
          message: "Too many requests. Try again in a few minutes.",
          status: 429,
        },
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(limit.retryAfterSeconds),
        },
      },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
  } | null;
  const email = typeof body?.email === "string" ? body.email.trim() : "";

  if (!isValidEmail(email)) {
    return Response.json(
      { error: { message: "Enter a valid email address." } },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    return Response.json(await getSignInRateLimitStatus(email), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json(
      { error: { message: "Sign-in protection is temporarily unavailable." } },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
