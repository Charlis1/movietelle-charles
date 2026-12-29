export function slugifyName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function uniqueSlug(
  base: string,
  used: Set<string>,
  suffix?: string,
): string {
  const normalized = base || "property";
  if (!used.has(normalized)) {
    return normalized;
  }
  const firstTail = suffix ?? crypto.randomUUID().slice(0, 8);
  let candidate = `${normalized}-${firstTail}`;
  let attempts = 0;
  while (used.has(candidate) && attempts < 10) {
    attempts += 1;
    candidate = `${normalized}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return candidate;
}
