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
  if (room.archived !== undefined && typeof room.archived !== "boolean") {
    return "Room archived flag must be a boolean.";
  }
  if (
    room.ttlockLockId !== undefined &&
    room.ttlockLockId !== null &&
    (!isFiniteNumberInRange(room.ttlockLockId, 1, Number.MAX_SAFE_INTEGER) ||
      !Number.isInteger(room.ttlockLockId))
  ) {
    return "Room TTLock lock ID must be a positive integer.";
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
  if (
    property.archived !== undefined &&
    typeof property.archived !== "boolean"
  ) {
    return "Property archived flag must be a boolean.";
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

const ALLOWED_CREATE_PAYMENT_METHODS = new Set([
  "GCash",
  "Maya",
  "Bank transfer",
  "Card",
  "Cash",
]);

const ALLOWED_CREATE_PAYMENT_STATUSES = new Set([
  "paid",
  "partial",
  "pending",
  "overdue",
]);

const ALLOWED_TASK_TYPES = new Set([
  "housekeeping",
  "maintenance",
  "assistance",
]);

export interface PaymentCreateValues {
  reservationId: string;
  amount: number;
  method: "GCash" | "Maya" | "Bank transfer" | "Card" | "Cash";
  status: "paid" | "partial" | "pending" | "overdue";
  reference: string;
  paidAt: string;
}

export function validatePaymentCreate(
  body: Record<string, unknown>,
): { ok: true; value: PaymentCreateValues } | { ok: false; message: string } {
  const reservationId =
    typeof body.reservationId === "string" ? body.reservationId.trim() : "";
  if (!reservationId) {
    return { ok: false, message: "Select a reservation for this payment." };
  }
  const amount = body.amount;
  if (
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 100_000_000
  ) {
    return { ok: false, message: "Enter a payment amount greater than zero." };
  }
  const method = typeof body.method === "string" ? body.method : "Cash";
  if (!ALLOWED_CREATE_PAYMENT_METHODS.has(method)) {
    return {
      ok: false,
      message:
        "Payment method must be GCash, Maya, Bank transfer, Card, or Cash.",
    };
  }
  const status = typeof body.status === "string" ? body.status : "paid";
  if (!ALLOWED_CREATE_PAYMENT_STATUSES.has(status)) {
    return {
      ok: false,
      message: "Payment status must be paid, partial, pending, or overdue.",
    };
  }
  const reference =
    typeof body.reference === "string" ? body.reference.trim() : "";
  if (reference.length > 160) {
    return {
      ok: false,
      message: "Payment reference must be under 160 characters.",
    };
  }
  const paidAt =
    typeof body.paidAt === "string" && body.paidAt.trim()
      ? body.paidAt.trim()
      : new Date().toISOString();
  if (paidAt.length > 64) {
    return { ok: false, message: "Invalid payment date." };
  }
  return {
    ok: true,
    value: {
      reservationId,
      amount: Math.round(amount),
      method: method as PaymentCreateValues["method"],
      status: status as PaymentCreateValues["status"],
      reference,
      paidAt,
    },
  };
}

export interface TaskCreateValues {
  title: string;
  roomId: string;
  type: "housekeeping" | "maintenance" | "assistance";
  assignee: string;
  dueAt: string;
}

export function validateTaskCreate(
  body: Record<string, unknown>,
): { ok: true; value: TaskCreateValues } | { ok: false; message: string } {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (title.length < 2 || title.length > 160) {
    return { ok: false, message: "Task title must be 2 to 160 characters." };
  }
  const roomId = typeof body.roomId === "string" ? body.roomId.trim() : "";
  if (!roomId) {
    return { ok: false, message: "Select a room for this task." };
  }
  const type = typeof body.type === "string" ? body.type : "housekeeping";
  if (!ALLOWED_TASK_TYPES.has(type)) {
    return {
      ok: false,
      message: "Task type must be housekeeping, maintenance, or assistance.",
    };
  }
  const assignee =
    typeof body.assignee === "string" ? body.assignee.trim() : "";
  if (assignee.length < 2 || assignee.length > 100) {
    return { ok: false, message: "Assignee must be 2 to 100 characters." };
  }
  const dueAt =
    typeof body.dueAt === "string" && body.dueAt.trim()
      ? body.dueAt.trim()
      : new Date().toISOString();
  if (dueAt.length > 64) {
    return { ok: false, message: "Invalid due date." };
  }
  return {
    ok: true,
    value: {
      title,
      roomId,
      type: type as TaskCreateValues["type"],
      assignee,
      dueAt,
    },
  };
}
