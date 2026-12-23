"use client";

import { apiErrorStatus, userFacingError } from "@/lib/api-error";
import { useToday } from "@/hooks/use-today";
import { useWorkspaceHydrationMode } from "@/components/providers/workspace-hydration-mode";
import { movietelleApi } from "@/services/api";
import { useActiveOrganizationSlug } from "@/services/http/organization-headers";
import { httpGetPublicCatalog } from "@/services/http/public-catalog-api";
import {
  emptyAppData,
  mergeWorkspaceSettings,
} from "@/services/app-data/defaults";
import { applyAction, type DataAction } from "@/services/app-data/store";
import type {
  BeginBookingInput,
  BeginBookingResult,
  ProcessPaymentResult,
  SimulatedPaymentOutcome,
} from "@/services/booking/checkout-types";
import { bookingId } from "@/services/booking/records";
import {
  httpPatchReservation,
  httpUpdatePayment,
  httpUpdateSettings,
  httpUpdateTask,
  httpUpsertGuest,
  httpUpsertProperty,
  httpUpsertRoom,
  httpUpsertRoomType,
} from "@/services/http/admin-resources-api";
import {
  httpBeginBooking,
  httpProcessBookingPayment,
  httpReleaseBookingHold,
} from "@/services/http/public-booking-api";
import { accessEligibility } from "@/services/selectors";
import type {
  Activity,
  AppData,
  BookingAttempt,
  BookingHold,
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
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from "react";

export type {
  BeginBookingInput,
  BeginBookingResult,
  ProcessPaymentResult,
} from "@/services/booking/checkout-types";

interface AppDataContextValue {
  data: AppData;
  ready: boolean;
  error: string | null;
  dispatch: React.Dispatch<DataAction>;
  submitGuestRegistration: (registration: Registration) => Promise<void>;
  submitGuestCheckout: (input: {
    token: string;
    notes: string;
    inventoryConfirmed: boolean;
    hostReview?: { rating: number; comment?: string };
  }) => Promise<void>;
  markUnderReview: (reservationId: string) => Promise<void>;
  approveIdentity: (reservationId: string) => Promise<void>;
  releaseAccess: (reservationId: string) => Promise<void>;
  rejectIdentity: (reservationId: string, note: string) => Promise<void>;
  confirmArrival: (reservationId: string) => Promise<void>;
  completeCheckout: (reservationId: string) => Promise<void>;
  cancelReservation: (reservationId: string) => Promise<void>;
  reassignReservationStay: (
    reservationId: string,
    input: { checkIn: string; checkOut: string; roomId: string },
  ) => Promise<Reservation>;
  updateGuest: (guest: Guest) => Promise<void>;
  upsertProperty: (property: Property) => Promise<void>;
  upsertRoomType: (roomType: RoomType) => Promise<void>;
  upsertRoom: (room: Room) => Promise<void>;
  updatePayment: (id: string, patch: Partial<Payment>) => Promise<void>;
  updateTask: (id: string, patch: Partial<StaffTask>) => Promise<void>;
  updateSettings: (patch: Partial<AppData["settings"]>) => Promise<void>;
  addActivity: (activity: Activity) => void;
  beginBookingCheckout: (
    input: BeginBookingInput,
  ) => Promise<BeginBookingResult>;
  processBookingPayment: (
    attemptId: string,
    outcome: SimulatedPaymentOutcome,
  ) => Promise<ProcessPaymentResult>;
  releaseBookingHold: (holdId: string) => Promise<void>;
  refreshSnapshotFromApi: () => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

const CHECKOUT_SESSION_KEY = "movietelle:checkout-attempt:v1";

type CheckoutSession = { attempt: BookingAttempt; hold: BookingHold };

function readCheckoutSession(): CheckoutSession | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(CHECKOUT_SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<CheckoutSession> | null;
    if (!parsed?.attempt?.id || !parsed?.hold?.id) {
      return null;
    }
    return { attempt: parsed.attempt, hold: parsed.hold };
  } catch {
    return null;
  }
}

function writeCheckoutSession(value: CheckoutSession): void {
  try {
    window.sessionStorage.setItem(CHECKOUT_SESSION_KEY, JSON.stringify(value));
  } catch {}
}

function clearCheckoutSession(): void {
  try {
    window.sessionStorage.removeItem(CHECKOUT_SESSION_KEY);
  } catch {}
}

function now(): string {
  return new Date().toISOString();
}

function normalizeSnapshotData(parsed: AppData): AppData {
  const defaults = emptyAppData();
  return {
    ...defaults,
    ...parsed,
    reservations: parsed.reservations.map((reservation) => ({
      ...reservation,
      confirmationToken: reservation.confirmationToken ?? null,
      pricingSnapshot: reservation.pricingSnapshot ?? null,
      paymentSnapshot: reservation.paymentSnapshot ?? null,
      specialRequests: reservation.specialRequests ?? "",
      additionalGuests: reservation.additionalGuests ?? [],
    })),
    bookingHolds: parsed.bookingHolds ?? defaults.bookingHolds,
    roomBlocks: parsed.roomBlocks ?? defaults.roomBlocks,
    bookingAttempts: parsed.bookingAttempts ?? defaults.bookingAttempts,
    paymentTransactions:
      parsed.paymentTransactions ?? defaults.paymentTransactions,
    roomTypes:
      Array.isArray(parsed.roomTypes) && parsed.roomTypes.length
        ? parsed.roomTypes
        : defaults.roomTypes,
    settings: mergeWorkspaceSettings(parsed.settings),
  };
}

function activity(
  type: Activity["type"],
  title: string,
  description: string,
  reservationId?: string,
): Activity {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    description,
    type,
    at: now(),
    reservationId,
  };
}

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [data, dispatch] = useReducer(applyAction, undefined, emptyAppData);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = useToday();
  const hydrationMode = useWorkspaceHydrationMode();
  const activeHostSlug = useActiveOrganizationSlug();

  const loadWorkspaceData = useCallback(async () => {
    if (hydrationMode === "empty") {
      return emptyAppData();
    }
    if (hydrationMode === "admin-snapshot") {
      try {
        return await movietelleApi.getSnapshot();
      } catch (error) {
        // A signed-in user with no workspace (or an unknown tenant slug) is
        // routed by the desk picker; don't surface a raw tenant error.
        const status = apiErrorStatus(error);
        if (status === 403 || status === 404) {
          return emptyAppData();
        }
        throw error;
      }
    }
    return httpGetPublicCatalog(activeHostSlug);
  }, [activeHostSlug, hydrationMode]);

  const refreshSnapshotFromApi = useCallback(async () => {
    try {
      const snapshot = await loadWorkspaceData();
      setError(null);
      dispatch({ type: "hydrate", data: normalizeSnapshotData(snapshot) });
    } catch (err) {
      setError(userFacingError(err, "Failed to load workspace data."));
      throw err;
    }
  }, [loadWorkspaceData]);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      setReady(false);
      // Clear the previous tenant's rows immediately so Host A data never
      // flashes while Host B's snapshot is loading.
      dispatch({ type: "hydrate", data: emptyAppData() });
      try {
        const snapshot = await loadWorkspaceData();
        if (!cancelled) {
          setError(null);
          dispatch({ type: "hydrate", data: normalizeSnapshotData(snapshot) });
          // The public catalog carries live occupancy but not the guest's own
          // in-flight attempt, so a reload would otherwise strand the hold.
          if (hydrationMode === "public-catalog") {
            const saved = readCheckoutSession();
            if (
              saved &&
              saved.attempt.status === "PENDING_PAYMENT" &&
              saved.hold.expiresAt > new Date().toISOString()
            ) {
              dispatch({ type: "booking/hold/add", hold: saved.hold });
              dispatch({ type: "booking/attempt/add", attempt: saved.attempt });
            } else if (saved) {
              clearCheckoutSession();
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(userFacingError(err, "Failed to load workspace data."));
        }
      }
      if (!cancelled) {
        setReady(true);
      }
    };

    const timer = window.setTimeout(() => {
      void init();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [hydrationMode, loadWorkspaceData]);

  useEffect(() => {
    const expire = () =>
      dispatch({ type: "booking/expire", now: new Date().toISOString() });
    expire();
    const timer = window.setInterval(expire, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const submitGuestRegistration = useCallback(
    async (registration: Registration) => {
      const confirmed = await movietelleApi.submitRegistration({
        token: registration.token,
        registration,
      });
      dispatch({
        type: "registration/submit",
        registration: confirmed,
        activity: activity(
          "registration",
          "Registration submitted",
          `${confirmed.primaryGuest.fullName} completed the guest form.`,
          confirmed.reservationId,
        ),
      });
    },
    [],
  );

  const submitGuestCheckout = useCallback(
    async (input: {
      token: string;
      notes: string;
      inventoryConfirmed: boolean;
      hostReview?: { rating: number; comment?: string };
    }) => {
      const result = await movietelleApi.completeCheckout(input);
      dispatch({
        type: "reservation/update",
        id: result.reservation.id,
        patch: {
          operationalStatus: result.reservation.operationalStatus,
          lifecycleStatus: result.reservation.lifecycleStatus,
          checkedOutAt: result.reservation.checkedOutAt,
        },
        activity: activity(
          "checkout",
          "Check-out completed",
          "Departure confirmed and the room was returned to housekeeping.",
          result.reservation.id,
        ),
      });
      dispatch({ type: "checkout/add", record: result.checkOut });
    },
    [],
  );

  const markUnderReview = useCallback(async (reservationId: string) => {
    const result =
      await movietelleApi.markReservationUnderReview(reservationId);
    dispatch({
      type: "reservation/update",
      id: reservationId,
      patch: {
        registrationStatus: result.reservation.registrationStatus,
        operationalStatus: result.reservation.operationalStatus,
      },
      activity: activity(
        "registration",
        "Registration under review",
        "A staff member opened a registration for review.",
        reservationId,
      ),
    });
    if (result.registration) {
      dispatch({
        type: "registration/review",
        id: result.registration.id,
        status: "under_review",
        reviewNote: "Pending staff verification.",
      });
    } else {
      dispatch({
        type: "registration/review",
        id: `reg-${reservationId}`,
        status: "under_review",
        reviewNote: "Pending staff verification.",
      });
    }
  }, []);

  const approveIdentity = useCallback(async (reservationId: string) => {
    const result =
      await movietelleApi.approveReservationIdentity(reservationId);
    dispatch({
      type: "registration/review",
      id: result.registration?.id ?? `reg-${reservationId}`,
      status: "approved",
      reviewNote: null,
    });
    dispatch({
      type: "reservation/update",
      id: reservationId,
      patch: {
        registrationStatus: result.reservation.registrationStatus,
        operationalStatus: result.reservation.operationalStatus,
      },
      activity: activity(
        "registration",
        "Identification approved",
        "Staff cleared the guest ID. Release access when property conditions are met.",
        reservationId,
      ),
    });
  }, []);

  const releaseAccess = useCallback(
    async (reservationId: string) => {
      const reservation = data.reservations.find(
        (item) => item.id === reservationId,
      );
      if (!reservation || reservation.registrationStatus !== "approved") {
        return;
      }
      const eligibility = accessEligibility(
        data,
        reservation,
        today || reservation.checkIn,
      );
      if (!eligibility.allowed) {
        return;
      }
      const result =
        await movietelleApi.releaseReservationAccess(reservationId);
      dispatch({
        type: "reservation/update",
        id: reservationId,
        patch: {
          registrationStatus: result.reservation.registrationStatus,
          operationalStatus: result.reservation.operationalStatus,
          accessReleasedAt: result.reservation.accessReleasedAt,
        },
        activity: activity(
          "arrival",
          "Access instructions released",
          "Manual access details unlocked for the guest.",
          reservationId,
        ),
      });
    },
    [data, today],
  );

  const rejectIdentity = useCallback(
    async (reservationId: string, note: string) => {
      const result = await movietelleApi.rejectReservationIdentity({
        reservationId,
        note,
      });
      dispatch({
        type: "registration/review",
        id: result.registration?.id ?? `reg-${reservationId}`,
        status: "in_progress",
        reviewNote: note,
      });
      dispatch({
        type: "reservation/update",
        id: reservationId,
        patch: {
          registrationStatus: result.reservation.registrationStatus,
          operationalStatus: result.reservation.operationalStatus,
          accessReleasedAt: result.reservation.accessReleasedAt,
        },
        activity: activity(
          "registration",
          "Identification needs updates",
          "Staff returned the registration with a note for the guest.",
          reservationId,
        ),
      });
    },
    [],
  );

  const confirmArrival = useCallback(async (reservationId: string) => {
    const result = await movietelleApi.confirmReservationArrival(reservationId);
    dispatch({
      type: "reservation/update",
      id: reservationId,
      patch: {
        operationalStatus: result.reservation.operationalStatus,
        lifecycleStatus: result.reservation.lifecycleStatus,
        arrivalConfirmedAt: result.reservation.arrivalConfirmedAt,
        checkedInAt: result.reservation.checkedInAt,
      },
      activity: activity(
        "arrival",
        "Arrival confirmed",
        "Guest checked in and room access is active.",
        reservationId,
      ),
    });
    if (result.checkIn) {
      dispatch({ type: "checkin/add", record: result.checkIn });
    }
  }, []);

  const completeCheckout = useCallback(async (reservationId: string) => {
    const result = await movietelleApi.completeStaffCheckout(reservationId);
    dispatch({
      type: "reservation/update",
      id: reservationId,
      patch: {
        operationalStatus: result.reservation.operationalStatus,
        lifecycleStatus: result.reservation.lifecycleStatus,
        checkedOutAt: result.reservation.checkedOutAt,
      },
      activity: activity(
        "checkout",
        "Check-out completed",
        "Departure confirmed and the room was returned to housekeeping.",
        reservationId,
      ),
    });
    if (result.checkOut) {
      dispatch({ type: "checkout/add", record: result.checkOut });
    }
  }, []);

  const reassignReservationStay = useCallback(
    async (
      reservationId: string,
      input: { checkIn: string; checkOut: string; roomId: string },
    ) => {
      const reservation = await httpPatchReservation(reservationId, input);
      dispatch({
        type: "reservation/update",
        id: reservationId,
        patch: reservation,
        activity: activity(
          "registration",
          "Stay reassigned",
          "Dates or room were updated after an availability check.",
          reservationId,
        ),
      });
      return reservation;
    },
    [],
  );

  const cancelReservation = useCallback(async (reservationId: string) => {
    const patch = {
      operationalStatus: "cancelled" as const,
      bookingStatus: "cancelled" as const,
      lifecycleStatus: "CANCELLED" as const,
      accessReleasedAt: null,
    };
    await httpPatchReservation(reservationId, patch);
    dispatch({
      type: "reservation/update",
      id: reservationId,
      patch,
      activity: activity(
        "registration",
        "Reservation cancelled",
        "The booking was cancelled by staff.",
        reservationId,
      ),
    });
  }, []);

  const beginBookingCheckout = useCallback(
    async (input: BeginBookingInput): Promise<BeginBookingResult> => {
      const result = await httpBeginBooking(input);
      if (!result.ok) {
        return result;
      }
      dispatch({ type: "booking/hold/add", hold: result.hold });
      dispatch({ type: "booking/attempt/add", attempt: result.attempt });
      writeCheckoutSession({ attempt: result.attempt, hold: result.hold });
      return result;
    },
    [],
  );

  const processBookingPayment = useCallback(
    async (
      attemptId: string,
      outcome: SimulatedPaymentOutcome,
    ): Promise<ProcessPaymentResult> => {
      const result = await httpProcessBookingPayment(attemptId, outcome);
      if (result.ok && result.confirm) {
        clearCheckoutSession();
        dispatch({
          type: "booking/confirm",
          now: result.confirm.now,
          attemptId: result.confirm.attemptId,
          holdId: result.confirm.holdId,
          guest: result.confirm.guest,
          reservation: result.confirm.reservation,
          payment: result.confirm.payment,
          transaction: result.confirm.transaction,
          activity: activity(
            "payment",
            "Direct booking confirmed",
            `${result.confirm.guest.fullName} booked ${result.confirm.reservation.code} · ${result.confirm.reservation.checkIn} to ${result.confirm.reservation.checkOut}.`,
            result.confirm.reservation.id,
          ),
        });
        return {
          ok: true,
          reservation: result.reservation,
          confirmationToken: result.confirmationToken,
        };
      }
      if (!result.ok) {
        const failed = result as {
          ok: false;
          message: string;
          attempt?: BookingAttempt;
          hold?: BookingHold;
          transaction?: PaymentTransaction;
        };
        if (failed.transaction) {
          dispatch({
            type: "booking/transaction/add",
            transaction: failed.transaction,
          });
        }
        if (failed.attempt) {
          dispatch({
            type: "booking/attempt/update",
            id: failed.attempt.id,
            patch: {
              status: failed.attempt.status,
              paymentState: failed.attempt.paymentState,
              updatedAt: failed.attempt.updatedAt,
            },
          });
        }
        if (failed.hold) {
          dispatch({
            type: "booking/hold/status",
            id: failed.hold.id,
            status: failed.hold.status as BookingHold["status"],
          });
        }
        if (
          (failed.attempt && failed.attempt.status !== "PENDING_PAYMENT") ||
          (failed.hold && failed.hold.status !== "active")
        ) {
          clearCheckoutSession();
        }
        return { ok: false, message: failed.message };
      }
      return { ok: false, message: "Invalid payment response." };
    },
    [],
  );

  const releaseBookingHold = useCallback(async (holdId: string) => {
    const result = await httpReleaseBookingHold(holdId);
    if (!result.ok) {
      throw new Error(result.message ?? "Unable to release the booking hold.");
    }
    clearCheckoutSession();
    dispatch({ type: "booking/hold/status", id: holdId, status: "released" });
  }, []);

  const updatePayment = useCallback(
    async (id: string, patch: Partial<Payment>) => {
      const payment = data.payments.find((item) => item.id === id);
      const previousRefund = payment?.refundedAmount ?? 0;
      const saved = await httpUpdatePayment(id, patch);
      dispatch({ type: "payment/update", id, patch: saved.payment });
      if (saved.reservation) {
        dispatch({
          type: "reservation/update",
          id: saved.reservation.id,
          patch: {
            paymentStatus: saved.reservation.paymentStatus,
            balance: saved.reservation.balance,
          },
        });
      }
      const nextRefund = patch.refundedAmount ?? previousRefund;
      if (!payment || nextRefund <= previousRefund) {
        return;
      }
      const refunded = nextRefund - previousRefund;
      dispatch({
        type: "booking/transaction/add",
        transaction: {
          id: bookingId("txn"),
          attemptId: null,
          reservationId: payment.reservationId,
          kind: "refund",
          state:
            nextRefund >= (patch.amount ?? payment.amount)
              ? "REFUNDED"
              : "PARTIALLY_REFUNDED",
          amount: refunded,
          method: patch.method ?? payment.method,
          reference: `RF-${payment.reference.slice(-8).toUpperCase()}`,
          createdAt: new Date().toISOString(),
          note: "Refund recorded from the staff workspace.",
        },
      });
    },
    [data.payments],
  );

  const value = useMemo<AppDataContextValue>(
    () => ({
      data,
      ready,
      dispatch,
      submitGuestRegistration,
      submitGuestCheckout,
      markUnderReview,
      approveIdentity,
      releaseAccess,
      rejectIdentity,
      confirmArrival,
      completeCheckout,
      cancelReservation,
      reassignReservationStay,
      updateGuest: async (guest) => {
        await httpUpsertGuest(guest);
        dispatch({ type: "guest/upsert", guest });
      },
      upsertProperty: async (property) => {
        await httpUpsertProperty(property);
        dispatch({ type: "property/upsert", property });
      },
      upsertRoomType: async (roomType) => {
        await httpUpsertRoomType(roomType);
        dispatch({ type: "room-type/upsert", roomType });
      },
      upsertRoom: async (room) => {
        await httpUpsertRoom(room);
        dispatch({ type: "room/upsert", room });
      },
      updatePayment,
      updateTask: async (id, patch) => {
        await httpUpdateTask(id, patch);
        dispatch({ type: "task/update", id, patch });
      },
      updateSettings: async (patch) => {
        const settings = await httpUpdateSettings(patch);
        dispatch({ type: "settings/update", patch: settings });
      },
      addActivity: (item) => dispatch({ type: "activity/add", activity: item }),
      beginBookingCheckout,
      processBookingPayment,
      releaseBookingHold,
      refreshSnapshotFromApi,
      error,
    }),
    [
      data,
      ready,
      error,
      refreshSnapshotFromApi,
      submitGuestRegistration,
      submitGuestCheckout,
      markUnderReview,
      approveIdentity,
      releaseAccess,
      rejectIdentity,
      confirmArrival,
      completeCheckout,
      cancelReservation,
      reassignReservationStay,
      beginBookingCheckout,
      processBookingPayment,
      releaseBookingHold,
      updatePayment,
    ],
  );

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  );
}

export function useAppData(): AppDataContextValue {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error("useAppData must be used inside AppDataProvider");
  }
  return context;
}
