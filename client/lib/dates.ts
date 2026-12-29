const DAY_MS = 24 * 60 * 60 * 1000;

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

export function addDays(isoDate: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return "";
  }
  const date = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return toISODate(new Date(date.getTime() + days * DAY_MS));
}

export function daysFromToday(offset: number): string {
  return addDays(todayISO(), offset);
}

export function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Manila",
  }).format(new Date(`${isoDate}T12:00:00Z`));
}

export function formatShortDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(`${isoDate}T12:00:00Z`));
}

export function formatWeekday(isoDate: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    weekday: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(`${isoDate}T12:00:00Z`));
}

export function formatDateTime(value: string): string {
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
  }).format(new Date(`${isoDate}T12:00:00Z`));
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

export function nightsBetween(checkIn: string, checkOut: string): number {
  const start = new Date(`${checkIn}T12:00:00Z`).getTime();
  const end = new Date(`${checkOut}T12:00:00Z`).getTime();
  return Math.max(0, Math.round((end - start) / DAY_MS));
}

export function calendarDaysUntil(fromDate: string, toDate: string): number {
  const start = new Date(`${fromDate}T12:00:00Z`).getTime();
  const end = new Date(`${toDate}T12:00:00Z`).getTime();
  return Math.max(0, Math.round((end - start) / DAY_MS));
}

/**
 * Hours from `now` until check-in on the given date. Manila is a fixed UTC+8
 * offset, so the timestamp can be built without a timezone database. Returns
 * null when the date is not a calendar date.
 */
export function hoursUntilArrival(
  checkIn: string,
  checkInTime: string,
  nowMs: number = Date.now(),
): number | null {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(checkIn);
  if (!date) {
    return null;
  }
  const time = /^(\d{2}):(\d{2})$/.exec(checkInTime);
  const hour = time ? Number(time[1]) : 0;
  const minute = time ? Number(time[2]) : 0;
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
  return isoDate === todayISO();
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
