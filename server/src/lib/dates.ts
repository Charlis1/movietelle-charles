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
