const HOUR_MS = 60 * 60 * 1000;

/** The app's business time zone; every calendar date is a Manila date. */
export const BUSINESS_TIME_ZONE = "Asia/Manila";
/** Manila has no daylight saving time, so its offset is always UTC+8. */
export const BUSINESS_UTC_OFFSET = "+08:00";
export const DEFAULT_MINIMUM_BOOKING_HOURS = 4;
export const MAX_BOOKING_HOURS = 720; // 30 days of hourly slots

const businessDateParts = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's calendar date (YYYY-MM-DD) in Manila, not UTC. */
export function todayISO(now: Date = new Date()): string {
  const parts = businessDateParts.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Turns a legacy date-only string into a Manila midnight local timestamp. */
export function normalizeStayTimestamp(value: string): string {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00`;
  }
  return trimmed;
}

/** Manila-local ISO string (`YYYY-MM-DDTHH:00`) to an absolute UTC instant. */
export function toBusinessInstant(value: string): string {
  return `${normalizeStayTimestamp(value)}:00${BUSINESS_UTC_OFFSET}`;
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(value);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

/** Whole-hour local datetime (`YYYY-MM-DDTHH:00`) in Manila time. */
export function isLocalDateTime(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match || match[3] !== "00") return false;
  return isCalendarDate(match[1]) && Number(match[2]) <= 23;
}

export function hoursBetween(checkIn: string, checkOut: string): number {
  const start = Date.parse(toBusinessInstant(checkIn));
  const end = Date.parse(toBusinessInstant(checkOut));
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return 0;
  }
  return Math.max(0, Math.round((end - start) / HOUR_MS));
}

export function addHours(value: string, hours: number): string {
  const instant = Date.parse(toBusinessInstant(value));
  if (Number.isNaN(instant)) {
    return value;
  }
  // Adding the UTC offset back renders the Manila wall-clock time as UTC text.
  return new Date(instant + hours * HOUR_MS + 8 * HOUR_MS)
    .toISOString()
    .slice(0, 16);
}
