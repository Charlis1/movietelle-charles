const ALLOWED_ROOM_STATUSES = new Set([
  "ready",
  "occupied",
  "cleaning",
  "maintenance",
  "blocked",
]);

const ALLOWED_TASK_STATUSES = new Set(["pending", "in_progress", "done"]);

export const STAFF_READINESS_STATUSES = new Set([
  "ready",
  "cleaning",
  "maintenance",
  "occupied",
]);

function isFiniteNumberInRange(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}

export function validateRoomUpsert(
  room: Record<string, unknown>,
): string | null {
  if (typeof room.propertyId !== "string" || !room.propertyId.trim()) {
    return "Room requires propertyId.";
  }
  if (
    room.name !== undefined &&
    (typeof room.name !== "string" ||
      !room.name.trim() ||
      room.name.length > 120)
  ) {
    return "Room name must be 1 to 120 characters.";
  }
  if (
    room.status !== undefined &&
    (typeof room.status !== "string" || !ALLOWED_ROOM_STATUSES.has(room.status))
  ) {
    return "Room status must be ready, occupied, cleaning, maintenance, or blocked.";
  }
  if (
    room.capacity !== undefined &&
    (!isFiniteNumberInRange(room.capacity, 1, 50) ||
      !Number.isInteger(room.capacity))
  ) {
    return "Room capacity must be a whole number between 1 and 50.";
  }
  if (
    room.ratePerNight !== undefined &&
    !isFiniteNumberInRange(room.ratePerNight, 0, 10_000_000)
  ) {
    return "Room nightly rate must be a non-negative number.";
  }
  if (
    room.sizeSqm !== undefined &&
    room.sizeSqm !== null &&
    !isFiniteNumberInRange(room.sizeSqm, 0, 100_000)
  ) {
    return "Room size must be a non-negative number.";
  }
  if (
    room.readinessNote !== undefined &&
    (typeof room.readinessNote !== "string" || room.readinessNote.length > 300)
  ) {
    return "Readiness note must be under 300 characters.";
  }
  return null;
}

export function validatePropertyUpsert(
  property: Record<string, unknown>,
): string | null {
  if (
    property.name !== undefined &&
    (typeof property.name !== "string" ||
      !property.name.trim() ||
      property.name.length > 160)
  ) {
    return "Property name must be 1 to 160 characters.";
  }
  if (
    property.description !== undefined &&
    (typeof property.description !== "string" ||
      property.description.length > 4000)
  ) {
    return "Property description must be under 4000 characters.";
  }
  if (
    property.amenities !== undefined &&
    (!Array.isArray(property.amenities) ||
      !property.amenities.every((item) => typeof item === "string"))
  ) {
    return "Property amenities must be a list of strings.";
  }
  if (
    property.photos !== undefined &&
    (!Array.isArray(property.photos) ||
      !property.photos.every((item) => typeof item === "string"))
  ) {
    return "Property photos must be a list of strings.";
  }
  return null;
}

export function validateGuestUpsert(
  guest: Record<string, unknown>,
): string | null {
  if (
    guest.fullName !== undefined &&
    (typeof guest.fullName !== "string" ||
      !guest.fullName.trim() ||
      guest.fullName.length > 160)
  ) {
    return "Guest full name must be 1 to 160 characters.";
  }
  if (
    guest.email !== undefined &&
    (typeof guest.email !== "string" || guest.email.length > 254)
  ) {
    return "Guest email must be a valid string.";
  }
  if (
    guest.phone !== undefined &&
    (typeof guest.phone !== "string" || guest.phone.length > 60)
  ) {
    return "Guest phone must be under 60 characters.";
  }
  if (
    guest.tags !== undefined &&
    (!Array.isArray(guest.tags) ||
      !guest.tags.every((item) => typeof item === "string"))
  ) {
    return "Guest tags must be a list of strings.";
  }
  return null;
}

export function validateTaskPatch(
  patch: Record<string, unknown>,
): { ok: true; status?: string } | { ok: false; message: string } {
  if (patch.roomId !== undefined) {
    return {
      ok: false,
      message: "Task room cannot be reassigned from this endpoint.",
    };
  }
  if (
    patch.status !== undefined &&
    (typeof patch.status !== "string" ||
      !ALLOWED_TASK_STATUSES.has(patch.status))
  ) {
    return {
      ok: false,
      message: "Task status must be pending, in_progress, or done.",
    };
  }
  return {
    ok: true,
    status: typeof patch.status === "string" ? patch.status : undefined,
  };
}
