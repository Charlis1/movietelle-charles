const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export const DEFAULT_MINIMUM_BOOKING_HOURS = 4;
export const MAX_BOOKING_HOURS = 720; // 30 days of hourly slots

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const manilaDateParts = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's calendar date (YYYY-MM-DD) in Manila, not UTC. */
export function todayISO(now: Date = new Date()): string {
  const parts = manilaDateParts.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Calendar date (Manila) for a timestamp, or "" when it cannot be parsed. */
export function manilaDateOf(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : todayISO(date);
}

/** The calendar date portion of a date or Manila-local datetime string. */
export function datePart(value: string): string {
  return value.slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  const part = datePart(isoDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(part)) {
    return "";
  }
  const date = new Date(`${part}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return toISODate(new Date(date.getTime() + days * DAY_MS));
}

export function daysFromToday(offset: number): string {
  return addDays(todayISO(), offset);
}

/** Turns a legacy date-only string into a Manila midnight local timestamp. */
export function normalizeStayTimestamp(value: string): string {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00`;
  }
  return trimmed;
}

export function toBusinessInstant(value: string): string {
  return `${normalizeStayTimestamp(value)}:00+08:00`;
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

export function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Manila",
  }).format(new Date(`${datePart(isoDate)}T12:00:00Z`));
}

export function formatShortDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(`${datePart(isoDate)}T12:00:00Z`));
}

export function formatWeekday(isoDate: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    weekday: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(`${datePart(isoDate)}T12:00:00Z`));
}

export function formatDateTime(value: string): string {
  if (isLocalDateTime(value) || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    return `${formatDate(value)} · ${formatTimeLabel(value.slice(11, 16))}`;
  }
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Manila",
  }).format(new Date(value));
}

export function formatMonthYear(isoDate: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    year: "numeric",
    timeZone: "Asia/Manila",
  }).format(new Date(`${datePart(isoDate)}T12:00:00Z`));
}

/** 24-hour HH:MM in Manila. */
export function formatTime24(value: string | Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Manila",
  }).format(new Date(value));
}

export function formatTime(value: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Manila",
  }).format(new Date(value));
}

/** Formats an HH:MM Manila-local clock time (e.g. `14:00` → `2:00 PM`). */
export function formatTimeLabel(hhmm: string): string {
  const [hourText, minuteText] = hhmm.split(":");
  const hour = Number(hourText);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    return hhmm;
  }
  const period = hour < 12 ? "AM" : "PM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${minuteText ?? "00"} ${period}`;
}

/** Short display of a stay's start and end times, e.g. `Aug 10 · 2:00 PM – 6:00 PM`. */
export function formatStayWindow(checkIn: string, checkOut: string): string {
  const start = normalizeStayTimestamp(checkIn);
  const end = normalizeStayTimestamp(checkOut);
  const startDay = datePart(start);
  const endDay = datePart(end);
  const startLabel = `${formatShortDate(startDay)} · ${formatTimeLabel(start.slice(11, 16))}`;
  const endLabel =
    startDay === endDay
      ? formatTimeLabel(end.slice(11, 16))
      : `${formatShortDate(endDay)} · ${formatTimeLabel(end.slice(11, 16))}`;
  return `${startLabel} – ${endLabel}`;
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  const start = new Date(`${datePart(checkIn)}T12:00:00Z`).getTime();
  const end = new Date(`${datePart(checkOut)}T12:00:00Z`).getTime();
  return Math.max(0, Math.round((end - start) / DAY_MS));
}

export function calendarDaysUntil(fromDate: string, toDate: string): number {
  return nightsBetween(fromDate, toDate);
}

/**
 * Hours from `now` until check-in. Manila is a fixed UTC+8 offset, so the
 * timestamp can be built without a timezone database. Returns null when the
 * date is not a calendar date or local datetime.
 */
export function hoursUntilArrival(
  checkIn: string,
  checkInTime: string,
  nowMs: number = Date.now(),
): number | null {
  const timestamp = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(checkIn);
  const date = timestamp ?? /^(\d{4})-(\d{2})-(\d{2})$/.exec(checkIn);
  if (!date) {
    return null;
  }
  const time = timestamp
    ? [timestamp[4], timestamp[5]]
    : (/^(\d{2}):(\d{2})$/.exec(checkInTime) ?? [null, null]);
  const hour = time[0] ? Number(time[0]) : 0;
  const minute = time[1] ? Number(time[1]) : 0;
  const arrivalMs = Date.UTC(
    Number(date[1]),
    Number(date[2]) - 1,
    Number(date[3]),
    hour - 8,
    minute,
  );
  return (arrivalMs - nowMs) / 3_600_000;
}

export function isToday(isoDate: string): boolean {
  return datePart(isoDate) === todayISO();
}

export function monthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat("en-PH", {
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month, 1)));
}

export interface CalendarCell {
  date: string;
  inMonth: boolean;
  isToday: boolean;
}

export function calendarCells(year: number, month: number): CalendarCell[] {
  const first = new Date(Date.UTC(year, month, 1));
  const startOffset = first.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
  const today = todayISO();

  return Array.from({ length: totalCells }, (_, index) => {
    const date = new Date(Date.UTC(year, month, index - startOffset + 1));
    const iso = toISODate(date);
    return {
      date: iso,
      inMonth: date.getUTCMonth() === month,
      isToday: iso === today,
    };
  });
}
