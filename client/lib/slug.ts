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
  const tail = suffix ?? crypto.randomUUID().slice(0, 8);
  const candidate = `${normalized}-${tail}`;
  return used.has(candidate)
    ? uniqueSlug(normalized, used, tail.slice(0, 4))
    : candidate;
}
