/**
 * A property's `accessInstructions` hold door codes and lockbox details.
 * Only staff, and a guest whose access has been released, may see them.
 */
export function withoutAccessInstructions(
  property: Record<string, unknown>,
): Record<string, unknown> {
  return { ...property, accessInstructions: [] };
}

/** Keeps the access instructions only once staff have released access. */
export function propertyForGuest(
  property: Record<string, unknown>,
  reservation: Record<string, unknown>,
): Record<string, unknown> {
  return reservation.accessReleasedAt
    ? property
    : withoutAccessInstructions(property);
}
