function asTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export type PropertyPublicationReadiness = {
  ready: boolean;
  issues: string[];
};

export function assessPropertyPublicationReadiness(input: {
  property: Record<string, unknown>;
  roomTypes: Array<Record<string, unknown>>;
  rooms: Array<Record<string, unknown>>;
}): PropertyPublicationReadiness {
  const issues: string[] = [];
  const property = input.property;
  const propertyId = asTrimmedString(property.id);

  const name = asTrimmedString(property.name);
  if (name.length < 2) {
    issues.push("Add a property name (at least 2 characters).");
  }
  if (asTrimmedString(property.city).length < 2) {
    issues.push("Add the property city.");
  }
  if (asTrimmedString(property.province).length < 2) {
    issues.push("Add the province or region.");
  }
  if (asTrimmedString(property.address).length < 4) {
    issues.push("Add the street address.");
  }
  if (asTrimmedString(property.description).length < 12) {
    issues.push("Add a guest-facing description (at least 12 characters).");
  }
  if (asTrimmedString(property.managerName).length < 2) {
    issues.push("Add a property manager name.");
  }
  if (asTrimmedString(property.managerPhone).length < 7) {
    issues.push("Add a reachable manager phone number.");
  }
  if (!/^\d{2}:\d{2}$/.test(asTrimmedString(property.checkInTime))) {
    issues.push("Set a check-in time (HH:MM).");
  }
  if (!/^\d{2}:\d{2}$/.test(asTrimmedString(property.checkOutTime))) {
    issues.push("Set a check-out time (HH:MM).");
  }
  if (asStringArray(property.amenities).length === 0) {
    issues.push("List at least one amenity.");
  }

  const propertyRoomTypes = propertyId
    ? input.roomTypes.filter(
        (row) => asTrimmedString(row.propertyId) === propertyId,
      )
    : input.roomTypes;
  const bookableTypes = propertyRoomTypes.filter((row) => {
    const baseRate = Number(row.baseRate ?? 0);
    const capacity = Number(row.capacity ?? 0);
    return (
      asTrimmedString(row.name).length >= 2 &&
      Number.isFinite(baseRate) &&
      baseRate > 0 &&
      Number.isFinite(capacity) &&
      capacity >= 1
    );
  });
  if (bookableTypes.length === 0) {
    issues.push(
      "Add at least one room type with a nightly rate and guest capacity.",
    );
  }

  const bookableTypeIds = new Set(bookableTypes.map((row) => String(row.id)));
  const inventoryRooms = input.rooms.filter((row) => {
    const roomPropertyId = asTrimmedString(row.propertyId);
    if (propertyId && roomPropertyId && roomPropertyId !== propertyId) {
      return false;
    }
    const status = asTrimmedString(row.status);
    if (status === "blocked" || status === "maintenance") {
      return false;
    }
    return bookableTypeIds.has(String(row.roomTypeId));
  });
  if (inventoryRooms.length === 0) {
    issues.push(
      "Add at least one bookable room linked to a room type (not blocked or in maintenance).",
    );
  }

  return { ready: issues.length === 0, issues };
}
