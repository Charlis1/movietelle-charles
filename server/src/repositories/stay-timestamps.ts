/** Converts a Manila-local stay timestamp into an absolute Postgres instant. */
export function asDbTimestamp(value: string): string {
  const local = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00` : value;
  return `${local}:00+08:00`;
}

/** Renders a timestamptz column back as a Manila-local whole-hour string. */
export function localTimestampExpr(column: string): string {
  return `to_char(${column} AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD"T"HH24:MI')`;
}
