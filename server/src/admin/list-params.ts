import { todayISO } from "../lib/dates.js";

export function parseDateParam(value: unknown): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(`${value}T00:00:00Z`);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    ) {
      return value;
    }
  }
  return todayISO();
}

export function parseListParams(query: Record<string, unknown>): {
  page: number;
  pageSize: number;
  offset: number;
  query: string;
  propertyId: string;
} {
  const rawPage = Number(query.page);
  const page = Number.isFinite(rawPage)
    ? Math.min(100_000, Math.max(1, Math.floor(rawPage)))
    : 1;
  const rawPageSize = Number(query.pageSize) || Number(query.limit);
  const pageSize = Number.isFinite(rawPageSize)
    ? Math.min(100, Math.max(1, Math.floor(rawPageSize)))
    : 10;
  const offset = (page - 1) * pageSize;
  const search =
    typeof query.q === "string"
      ? query.q.trim()
      : typeof query.query === "string"
        ? query.query.trim()
        : "";
  const propertyId =
    typeof query.propertyId === "string" && query.propertyId
      ? query.propertyId
      : "all";
  return { page, pageSize, offset, query: search, propertyId };
}

export function listMeta(total: number, page: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const rangeStart = total ? (safePage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(safePage * pageSize, total);
  return {
    total,
    page: safePage,
    pageSize,
    totalPages,
    rangeStart,
    rangeEnd,
  };
}
