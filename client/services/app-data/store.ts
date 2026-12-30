import type {
  Activity,
  AppData,
  BookingAttempt,
  BookingHold,
  CheckInRecord,
  CheckOutRecord,
  Guest,
  Payment,
  PaymentTransaction,
  Property,
  Registration,
  Reservation,
  Room,
  RoomType,
  StaffTask,
} from "@/types/domain";

export type DataAction =
  | { type: "hydrate"; data: AppData }
  | { type: "reset"; data: AppData }
  | {
      type: "reservation/update";
      id: string;
      patch: Partial<Reservation>;
      activity?: Activity;
    }
  | {
      type: "registration/upsert";
      registration: Registration;
      reservationPatch?: Partial<Reservation>;
      activity?: Activity;
    }
  | {
      type: "registration/submit";
      registration: Registration;
      activity?: Activity;
    }
  | {
      type: "registration/review";
      id: string;
      status: Registration["status"];
      reviewNote: string | null;
      activity?: Activity;
    }
  | { type: "guest/upsert"; guest: Guest }
  | { type: "property/upsert"; property: Property }
  | { type: "property/delete"; propertyId: string }
  | { type: "room-type/upsert"; roomType: RoomType }
  | { type: "room-type/delete"; roomTypeId: string }
  | { type: "room/upsert"; room: Room }
  | { type: "room/delete"; roomId: string }
  | {
      type: "reservation/add";
      guest: Guest;
      reservation: Reservation;
      payment?: Payment | null;
      transaction?: PaymentTransaction | null;
      activity?: Activity;
    }
  | { type: "payment/add"; payment: Payment }
  | { type: "payment/update"; id: string; patch: Partial<Payment> }
  | { type: "task/add"; task: StaffTask }
  | { type: "task/update"; id: string; patch: Partial<StaffTask> }
  | { type: "settings/update"; patch: Partial<AppData["settings"]> }
  | { type: "activity/add"; activity: Activity }
  | { type: "checkin/add"; record: CheckInRecord }
  | { type: "checkout/add"; record: CheckOutRecord }
  | { type: "booking/hold/add"; hold: BookingHold }
  | {
      type: "booking/hold/status";
      id: string;
      status: BookingHold["status"];
    }
  | { type: "booking/attempt/add"; attempt: BookingAttempt }
  | {
      type: "booking/attempt/update";
      id: string;
      patch: Partial<BookingAttempt>;
    }
  | { type: "booking/transaction/add"; transaction: PaymentTransaction }
  | {
      type: "booking/confirm";
      now: string;
      attemptId: string;
      holdId: string;
      guest: Guest;
      reservation: Reservation;
      payment: Payment;
      transaction: PaymentTransaction;
      activity?: Activity;
    }
  | { type: "booking/expire"; now: string };

function replaceById<T extends { id: string }>(items: T[], item: T): T[] {
  const index = items.findIndex((entry) => entry.id === item.id);
  if (index === -1) {
    return [...items, item];
  }
  const next = [...items];
  next[index] = item;
  return next;
}

function patchById<T extends { id: string }>(
  items: T[],
  id: string,
  patch: Partial<T>,
): T[] {
  return items.map((item) => (item.id === id ? { ...item, ...patch } : item));
}

function paymentSummary(
  total: number,
  payments: Payment[],
  fallbackStatus: Payment["status"],
): { balance: number; paymentStatus: Payment["status"] } {
  const paid = payments.reduce((sum, payment) => {
    if (payment.status !== "paid" && payment.status !== "partial") {
      return sum;
    }
    return (
      sum +
      Math.max(
        0,
        Number(payment.amount ?? 0) - Number(payment.refundedAmount ?? 0),
      )
    );
  }, 0);
  const balance = Math.max(0, total - paid);
  const paymentStatus: Payment["status"] =
    balance <= 0 && total > 0
      ? "paid"
      : paid > 0
        ? "partial"
        : fallbackStatus === "refunded"
          ? "refunded"
          : "pending";
  return { balance, paymentStatus };
}

export function applyAction(data: AppData, action: DataAction): AppData {
  switch (action.type) {
    case "hydrate":
    case "reset":
      return action.data;
    case "reservation/update":
      return {
        ...data,
        reservations: patchById(data.reservations, action.id, action.patch),
        activities: action.activity
          ? [action.activity, ...data.activities]
          : data.activities,
      };
    case "registration/upsert": {
      const reservationId = action.registration.reservationId;
      return {
        ...data,
        registrations: replaceById(data.registrations, action.registration),
        reservations: action.reservationPatch
          ? patchById(data.reservations, reservationId, action.reservationPatch)
          : data.reservations,
        activities: action.activity
          ? [action.activity, ...data.activities]
          : data.activities,
      };
    }
    case "registration/submit": {
      const current = data.reservations.find(
        (reservation) => reservation.id === action.registration.reservationId,
      );
      const canAdvance =
        current &&
        ["not_started", "in_progress", "under_review"].includes(
          current.operationalStatus,
        );
      return {
        ...data,
        registrations: replaceById(data.registrations, action.registration),
        reservations: canAdvance
          ? patchById(data.reservations, current.id, {
              registrationStatus: "submitted",
              operationalStatus: "submitted",
            })
          : data.reservations,
        activities: action.activity
          ? [action.activity, ...data.activities]
          : data.activities,
      };
    }
    case "registration/review":
      return {
        ...data,
        registrations: patchById(data.registrations, action.id, {
          status: action.status,
          reviewNote: action.reviewNote,
          updatedAt: new Date().toISOString(),
        }),
        activities: action.activity
          ? [action.activity, ...data.activities]
          : data.activities,
      };
    case "guest/upsert":
      return { ...data, guests: replaceById(data.guests, action.guest) };
    case "property/upsert":
      return {
        ...data,
        properties: replaceById(data.properties, action.property),
      };
    case "property/delete": {
      const removedRoomIds = new Set(
        data.rooms
          .filter((room) => room.propertyId === action.propertyId)
          .map((room) => room.id),
      );
      return {
        ...data,
        properties: data.properties.filter(
          (property) => property.id !== action.propertyId,
        ),
        roomTypes: data.roomTypes.filter(
          (roomType) => roomType.propertyId !== action.propertyId,
        ),
        rooms: data.rooms.filter(
          (room) => room.propertyId !== action.propertyId,
        ),
        roomBlocks: data.roomBlocks.filter(
          (block) => !removedRoomIds.has(block.roomId),
        ),
        tasks: data.tasks.filter((task) => !removedRoomIds.has(task.roomId)),
      };
    }
    case "room-type/upsert":
      return {
        ...data,
        roomTypes: replaceById(data.roomTypes, action.roomType),
      };
    case "room-type/delete":
      return {
        ...data,
        roomTypes: data.roomTypes.filter(
          (roomType) => roomType.id !== action.roomTypeId,
        ),
      };
    case "room/upsert":
      return { ...data, rooms: replaceById(data.rooms, action.room) };
    case "room/delete":
      return {
        ...data,
        rooms: data.rooms.filter((room) => room.id !== action.roomId),
        roomBlocks: data.roomBlocks.filter(
          (block) => block.roomId !== action.roomId,
        ),
        tasks: data.tasks.filter((task) => task.roomId !== action.roomId),
      };
    case "reservation/add":
      return {
        ...data,
        guests: replaceById(data.guests, action.guest),
        reservations: [action.reservation, ...data.reservations],
        payments: action.payment
          ? replaceById(data.payments, action.payment)
          : data.payments,
        paymentTransactions: action.transaction
          ? replaceById(data.paymentTransactions, action.transaction)
          : data.paymentTransactions,
        activities: action.activity
          ? [action.activity, ...data.activities]
          : data.activities,
      };
    case "payment/add":
      return {
        ...data,
        payments: [action.payment, ...data.payments],
      };
    case "payment/update": {
      const current = data.payments.find((payment) => payment.id === action.id);
      if (!current) {
        return data;
      }
      const payment = { ...current, ...action.patch };
      const reservation = data.reservations.find(
        (item) => item.id === payment.reservationId,
      );
      const reservationPayments = data.payments
        .map((item) => (item.id === payment.id ? payment : item))
        .filter((item) => item.reservationId === payment.reservationId);
      const summary = reservation
        ? paymentSummary(
            reservation.totalAmount,
            reservationPayments,
            payment.status,
          )
        : null;
      return {
        ...data,
        payments: replaceById(data.payments, payment),
        reservations:
          reservation && summary
            ? patchById(data.reservations, reservation.id, {
                paymentStatus: summary.paymentStatus,
                balance: summary.balance,
              })
            : data.reservations,
      };
    }
    case "task/add":
      return {
        ...data,
        tasks: [action.task, ...data.tasks],
      };
    case "task/update":
      return {
        ...data,
        tasks: patchById(data.tasks, action.id, action.patch),
      };
    case "settings/update":
      return { ...data, settings: { ...data.settings, ...action.patch } };
    case "activity/add":
      return { ...data, activities: [action.activity, ...data.activities] };
    case "checkin/add":
      return {
        ...data,
        checkIns: replaceById(data.checkIns, action.record),
      };
    case "checkout/add":
      return {
        ...data,
        checkOuts: replaceById(data.checkOuts, action.record),
      };
    case "booking/hold/add":
      return {
        ...data,
        bookingHolds: replaceById(data.bookingHolds, action.hold),
      };
    case "booking/hold/status":
      return {
        ...data,
        bookingHolds: patchById(data.bookingHolds, action.id, {
          status: action.status,
        }),
      };
    case "booking/attempt/add":
      return {
        ...data,
        bookingAttempts: replaceById(data.bookingAttempts, action.attempt),
      };
    case "booking/attempt/update":
      return {
        ...data,
        bookingAttempts: patchById(data.bookingAttempts, action.id, {
          ...action.patch,
          updatedAt: action.patch.updatedAt ?? new Date().toISOString(),
        }),
      };
    case "booking/transaction/add":
      return {
        ...data,
        paymentTransactions: replaceById(
          data.paymentTransactions,
          action.transaction,
        ),
      };
    case "booking/confirm": {
      const attempt = data.bookingAttempts.find(
        (item) => item.id === action.attemptId,
      );
      // The API already confirmed payment and inventory; the local cache must
      // not veto a confirmed booking because it is a moment out of date.
      if (
        !attempt ||
        attempt.reservationId ||
        attempt.paymentState === "SUCCEEDED"
      ) {
        return data;
      }
      return {
        ...data,
        guests: replaceById(data.guests, action.guest),
        reservations: replaceById(data.reservations, action.reservation),
        payments: replaceById(data.payments, action.payment),
        paymentTransactions: replaceById(
          data.paymentTransactions,
          action.transaction,
        ),
        bookingAttempts: patchById(data.bookingAttempts, action.attemptId, {
          status: "CONFIRMED",
          paymentState: "SUCCEEDED",
          reservationId: action.reservation.id,
          confirmationToken: action.reservation.confirmationToken,
          updatedAt: action.now,
        }),
        bookingHolds: patchById(data.bookingHolds, action.holdId, {
          status: "converted",
        }),
        activities: action.activity
          ? [action.activity, ...data.activities]
          : data.activities,
      };
    }
    case "booking/expire": {
      const expiredHoldIds = new Set(
        data.bookingHolds
          .filter(
            (hold) => hold.status === "active" && hold.expiresAt <= action.now,
          )
          .map((hold) => hold.id),
      );
      if (!expiredHoldIds.size) {
        return data;
      }
      return {
        ...data,
        bookingHolds: data.bookingHolds.map((hold) =>
          expiredHoldIds.has(hold.id) ? { ...hold, status: "expired" } : hold,
        ),
        bookingAttempts: data.bookingAttempts.map((attempt) =>
          expiredHoldIds.has(attempt.holdId) &&
          attempt.status === "PENDING_PAYMENT"
            ? { ...attempt, status: "EXPIRED", updatedAt: action.now }
            : attempt,
        ),
      };
    }
  }
}
