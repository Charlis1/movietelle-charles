const phpCurrency = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

const decimalNumber = new Intl.NumberFormat("en-PH");

export function formatCurrency(value: number): string {
  return phpCurrency.format(value);
}

export function formatCompactCurrency(value: number): string {
  if (value >= 1_000_000) {
    return `₱${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `₱${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1)}k`;
  }
  return formatCurrency(value);
}

export function formatNumber(value: number): string {
  return decimalNumber.format(value);
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

// Accepts any value: guest names saved before the server validated
// registrations may not be text, and an avatar must never crash a page.
export function initials(name: unknown): string {
  if (typeof name !== "string") {
    return "";
  }
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function humanize(value: string): string {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
