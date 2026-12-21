export type ListingStatus = "pending" | "approved" | "rejected";

export function listingStatusFromPayload(
  payload: Record<string, unknown>,
): ListingStatus {
  const raw = payload.listingStatus;
  if (raw === "pending" || raw === "approved" || raw === "rejected") {
    return raw;
  }
  if (payload.listed === false) {
    return "pending";
  }
  return "approved";
}

export function isVisibleOnMarketplace(
  payload: Record<string, unknown>,
): boolean {
  return listingStatusFromPayload(payload) === "approved";
}

export function marketplaceListingSqlClause(alias = "o"): string {
  const p = `${alias}.payload`;
  return `(
    ${p}->>'listingStatus' = 'approved'
    OR (
      ${p}->>'listingStatus' IS NULL
      AND COALESCE(${p}->>'listed', 'true') <> 'false'
    )
  )`;
}
