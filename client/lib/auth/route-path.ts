const SAFE_SEGMENT = /^[A-Za-z0-9._~-]+$/;

/**
 * Joins decoded catch-all segments into an auth route path, or returns null
 * when a segment could change the path once it is placed in the upstream URL.
 * Without this, `x%2F..%2Fsign-in%2Femail` reaches the sign-in endpoint while
 * skipping the rate limits, which compare the path as text.
 */
export function authRoutePath(segments: string[]): string | null {
  const safe = segments.every(
    (segment) =>
      SAFE_SEGMENT.test(segment) && segment !== "." && segment !== "..",
  );
  return safe && segments.length > 0 ? segments.join("/") : null;
}
