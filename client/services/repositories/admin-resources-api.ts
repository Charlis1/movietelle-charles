import type {
  Activity,
  AppData,
  Guest,
  Payment,
  PaymentMethod,
  PaymentTransaction,
  Property,
  Reservation,
  Room,
  RoomBlock,
  RoomType,
  StaffTask,
} from "@/types/domain";
import { throwApiError } from "@/lib/api-error";
import { adminApiFetch } from "@/services/repositories/admin-fetch";

export interface ManualReservationInput {
  roomId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  guest: {
    fullName: string;
    email: string;
    phone: string;
    address?: string;
    city?: string;
    country?: string;
  };
  paymentStatus: "pending" | "partial" | "paid";
  paymentMethod: PaymentMethod;
  amountPaid?: number;
  specialRequests?: string;
  notes?: string;
}

export interface ManualReservationCreated {
  guest: Guest;
  reservation: Reservation;
  payment: Payment | null;
  transaction: PaymentTransaction | null;
  activity: Activity;
}

export interface RecordPaymentInput {
  reservationId: string;
  amount: number;
  method: PaymentMethod;
  status: "paid" | "partial" | "pending" | "overdue";
  reference?: string;
  paidAt?: string;
}

export interface CreateTaskInput {
  title: string;
  roomId: string;
  type: StaffTask["type"];
  assignee: string;
  dueAt?: string;
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export async function httpUpsertGuest(guest: Guest) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/guests/${encodeURIComponent(guest.id)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(guest),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to save guest.");
  }
}

export async function httpUpsertProperty(
  property: Property,
): Promise<Property> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/properties/${encodeURIComponent(property.id)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(property),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to save property.");
  }
  const body = (await response.json().catch(() => null)) as {
    property?: Property;
  } | null;
  return body?.property ?? property;
}

export async function httpCreateRoomBlock(block: Omit<RoomBlock, "id">) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/rooms/${encodeURIComponent(block.roomId)}/blocks`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(block),
    },
  );
  if (!response.ok) await throwApiError(response, "Unable to block dates.");
}

export async function httpRemoveRoomBlock(block: RoomBlock) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/rooms/${encodeURIComponent(block.roomId)}/blocks/${encodeURIComponent(block.id)}`,
    { method: "DELETE" },
  );
  if (!response.ok) await throwApiError(response, "Unable to remove block.");
}

export async function httpUpsertRoomType(roomType: RoomType) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/room-types/${encodeURIComponent(roomType.id)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(roomType),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to save room category.");
  }
  const body = (await response.json()) as { roomType: RoomType };
  return body.roomType;
}

export async function httpUpsertRoom(room: Room) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/rooms/${encodeURIComponent(room.id)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(room),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to save room.");
  }
}

export async function httpUpdateStaffRoomReadiness(
  roomId: string,
  input: { status: Room["status"]; readinessNote?: string },
): Promise<Room> {
  const response = await adminApiFetch(
    `${API_BASE}/api/staff/rooms/${encodeURIComponent(roomId)}/readiness`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to update room readiness.");
  }
  const body = (await response.json()) as { room: Room };
  return body.room;
}

export async function httpUpdatePayment(
  id: string,
  patch: Partial<Payment>,
): Promise<{
  payment: Payment;
  reservation?: Reservation;
  transaction?: PaymentTransaction | null;
}> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/payments/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to update payment.");
  }
  return (await response.json()) as {
    payment: Payment;
    reservation?: Reservation;
    transaction?: PaymentTransaction | null;
  };
}

export async function httpUpdateTask(id: string, patch: Partial<StaffTask>) {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/tasks/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to update task.");
  }
}

export async function httpUpdateSettings(
  patch: Partial<AppData["settings"]>,
): Promise<AppData["settings"]> {
  const response = await adminApiFetch(`${API_BASE}/api/admin/settings`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!response.ok) {
    await throwApiError(response, "Unable to save settings.");
  }
  const body = (await response.json()) as { settings?: AppData["settings"] };
  if (!body.settings) {
    throw new Error("Unable to save settings.");
  }
  return body.settings;
}

export async function httpPatchReservation(
  id: string,
  patch: Partial<Reservation>,
): Promise<Reservation> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/reservations/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to update reservation.");
  }
  const body = (await response.json()) as { reservation: Reservation };
  return body.reservation;
}

export async function httpCreateManualReservation(
  input: ManualReservationInput,
): Promise<ManualReservationCreated> {
  const response = await adminApiFetch(`${API_BASE}/api/admin/reservations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    await throwApiError(response, "Unable to create reservation.");
  }
  return (await response.json()) as ManualReservationCreated;
}

export async function httpDeleteRoom(roomId: string): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/rooms/${encodeURIComponent(roomId)}`,
    { method: "DELETE" },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to delete room.");
  }
}

export async function httpDeleteRoomType(roomTypeId: string): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/room-types/${encodeURIComponent(roomTypeId)}`,
    { method: "DELETE" },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to delete room category.");
  }
}

export async function httpCreatePayment(input: RecordPaymentInput): Promise<{
  payment: Payment;
  reservation?: Reservation;
  transaction?: PaymentTransaction | null;
}> {
  const response = await adminApiFetch(`${API_BASE}/api/admin/payments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    await throwApiError(response, "Unable to record payment.");
  }
  return (await response.json()) as {
    payment: Payment;
    reservation?: Reservation;
    transaction?: PaymentTransaction | null;
  };
}

export async function httpCreateTask(
  input: CreateTaskInput,
): Promise<StaffTask> {
  const response = await adminApiFetch(`${API_BASE}/api/admin/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    await throwApiError(response, "Unable to create task.");
  }
  const body = (await response.json()) as { task: StaffTask };
  return body.task;
}

export async function httpDeleteProperty(propertyId: string): Promise<void> {
  const response = await adminApiFetch(
    `${API_BASE}/api/admin/properties/${encodeURIComponent(propertyId)}`,
    { method: "DELETE" },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to delete property.");
  }
}
