const DAY_MS = 24 * 60 * 60 * 1000;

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

/** The app's business time zone; every calendar date is a Manila date. */
export const BUSINESS_TIME_ZONE = "Asia/Manila";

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
