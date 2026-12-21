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
import {
  isHoldActive,
  isPhysicalRoomAvailable,
} from "@/services/booking/availability";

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
  | { type: "room-type/upsert"; roomType: RoomType }
  | { type: "room/upsert"; room: Room }
  | { type: "payment/update"; id: string; patch: Partial<Payment> }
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

function balanceForPayment(
  total: number,
  status: Payment["status"],
  amount: number,
): number {
  if (status === "refunded") {
    return total;
  }
  if (status === "paid" || status === "partial") {
    return Math.max(0, total - amount);
  }
  return total;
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
    case "room-type/upsert":
      return {
        ...data,
        roomTypes: replaceById(data.roomTypes, action.roomType),
      };
    case "room/upsert":
      return { ...data, rooms: replaceById(data.rooms, action.room) };
    case "payment/update": {
      const current = data.payments.find((payment) => payment.id === action.id);
      if (!current) {
        return data;
      }
      const payment = { ...current, ...action.patch };
      const reservation = data.reservations.find(
        (item) => item.id === payment.reservationId,
      );
      return {
        ...data,
        payments: replaceById(data.payments, payment),
        reservations: reservation
          ? patchById(data.reservations, reservation.id, {
              paymentStatus: payment.status,
              balance: balanceForPayment(
                reservation.totalAmount,
                payment.status,
                payment.amount,
              ),
            })
          : data.reservations,
      };
    }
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
      const hold = data.bookingHolds.find((item) => item.id === action.holdId);
      if (
        !attempt ||
        attempt.reservationId ||
        attempt.paymentState === "SUCCEEDED" ||
        !hold ||
        !isHoldActive(hold, action.now) ||
        hold.roomId !== action.reservation.roomId ||
        !isPhysicalRoomAvailable(
          data,
          action.reservation.roomId,
          action.reservation.checkIn,
          action.reservation.checkOut,
          action.now,
          hold.id,
        )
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
