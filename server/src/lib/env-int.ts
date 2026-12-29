/** Reads a whole-number setting, using the fallback when unset or invalid. */
export function envInt(name: string, fallback: number, minimum = 1): number {
  const raw = process.env[name]?.trim();
  if (!raw) {
    return fallback;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= minimum ? value : fallback;
}
