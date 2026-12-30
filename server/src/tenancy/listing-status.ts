export type ListingStatus = "pending" | "approved" | "rejected";

export type PropertyListingStatus = ListingStatus | "draft";

/** Minimal shape the listing-status readers need from a payload/object. */
export interface ListingPayloadLike {
  readonly listingStatus?: unknown;
  readonly listed?: unknown;
  readonly [key: string]: unknown;
}

export function listingStatusFromPayload(
  payload: ListingPayloadLike,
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

export function isVisibleOnMarketplace(payload: ListingPayloadLike): boolean {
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

/** Properties never inherit org legacy auto-approve; missing status is draft. */
export function propertyListingStatusFromPayload(
  payload: ListingPayloadLike,
): PropertyListingStatus {
  const raw = payload.listingStatus;
  if (raw === "pending" || raw === "approved" || raw === "rejected") {
    return raw;
  }
  return "draft";
}

export function isPropertyVisibleOnMarketplace(
  payload: ListingPayloadLike,
): boolean {
  return (
    propertyListingStatusFromPayload(payload) === "approved" &&
    payload.archived !== true
  );
}

export function propertyMarketplaceListingSqlClause(
  propertyAlias = "p",
): string {
  const payload = `${propertyAlias}.payload`;
  return `(${payload}->>'listingStatus' = 'approved' AND COALESCE((${payload}->>'archived')::boolean, false) = false)`;
}

const PROPERTY_LISTING_PAYLOAD_KEYS = [
  "listingStatus",
  "listingReviewNote",
  "listed",
  "listingSubmittedAt",
] as const;

export function preservePropertyListingFields(
  incoming: Record<string, unknown>,
  existing: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...incoming };
  for (const key of PROPERTY_LISTING_PAYLOAD_KEYS) {
    delete next[key];
  }
  for (const key of PROPERTY_LISTING_PAYLOAD_KEYS) {
    if (key in existing) {
      next[key] = existing[key];
    }
  }
  return next;
}
