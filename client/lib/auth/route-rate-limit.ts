const WINDOW_MS = 15 * 60_000;
const MAX_TRACKED_KEYS = 10_000;

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

function clientIpFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    // Behind Render's single reverse proxy hop, the proxy appends the real
    // client IP to the right of any client-supplied X-Forwarded-For values.
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const rightmost = parts[parts.length - 1];
    if (rightmost) return rightmost;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

function pruneExpired(now: number): void {
  if (buckets.size < MAX_TRACKED_KEYS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
  if (buckets.size >= MAX_TRACKED_KEYS) {
    for (const key of buckets.keys()) {
      buckets.delete(key);
      if (buckets.size < MAX_TRACKED_KEYS) {
        break;
      }
    }
  }
}

export function checkAuthRouteRateLimit(
  request: Request,
  scope: string,
  limit: number,
  windowMs = WINDOW_MS,
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now();
  pruneExpired(now);

  const key = `${scope}:${clientIpFromRequest(request)}`;
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1_000),
      ),
    };
  }

  existing.count += 1;
  return { allowed: true };
}
