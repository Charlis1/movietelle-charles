"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Alert } from "@/components/ui/alert";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import { movietelleApi } from "@/services/api";
import {
  accessEligibility,
  enrichReservation,
  registrationProgress,
  stayNights,
} from "@/services/selectors";
import {
  CalendarDays,
  Check,
  CircleCheck,
  Clock,
  FileText,
  KeyRound,
  Lock,
  MapPin,
  UserRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span className="mt-0.5 text-muted">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-muted">{label}</p>
        <div className="mt-0.5 text-[13px] leading-5 text-ink">{value}</div>
      </div>
    </div>
  );
}

export function ReservationDetailDrawer({
  reservationId,
  onClose,
}: {
  reservationId: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const deskHref = useHostDeskHref();
  const {
    data,
    markUnderReview,
    approveIdentity,
    releaseAccess,
    rejectIdentity,
    confirmArrival,
    completeCheckout,
  } = useAppData();
  const { toast } = useToast();
  const today = useToday();
  const [openingId, setOpeningId] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    "review" | "approve" | "release" | "arrive" | "checkout" | null
  >(null);
  const actionInFlightRef = useRef(false);

  const runLifecycleAction = (
    action: "review" | "approve" | "release" | "arrive" | "checkout",
    task: () => Promise<void>,
    onSuccess: () => void,
    errorTitle: string,
  ) => {
    if (actionInFlightRef.current) {
      return;
    }
    actionInFlightRef.current = true;
    setPendingAction(action);
    void task()
      .then(onSuccess)
      .catch((error) => {
        toast.error(errorTitle, {
          description: userFacingError(error, "Try again shortly."),
        });
      })
      .finally(() => {
        actionInFlightRef.current = false;
        setPendingAction(null);
      });
  };

  if (!reservationId) {
    return null;
  }

  const enriched = data.reservations
    .filter((reservation) => reservation.id === reservationId)
    .map((reservation) => enrichReservation(data, reservation))[0];

  if (!enriched) {
    return null;
  }

  const { reservation, guest, property, room, registration } = enriched;
  const steps = [
    {
      label: "Registered",
      done: ["submitted", "under_review", "approved"].includes(
        reservation.registrationStatus,
      ),
    },
    {
      label: "Identity reviewed",
      done: reservation.registrationStatus === "approved",
    },
    {
      label: "Arrival confirmed",
      done: ["checked_in", "checked_out"].includes(
        reservation.operationalStatus,
      ),
    },
    {
      label: "Checked out",
      done: reservation.operationalStatus === "checked_out",
    },
  ];
  const unlocked = Boolean(reservation.accessReleasedAt);
  const eligibility = accessEligibility(
    data,
    reservation,
    today || reservation.checkIn,
  );
  const canMarkUnderReview = reservation.registrationStatus === "submitted";
  const inIdentityReview = reservation.registrationStatus === "under_review";
  const identityApproved = reservation.registrationStatus === "approved";
  const awaitingRelease =
    identityApproved && reservation.operationalStatus === "under_review";
  const releaseEligibility = accessEligibility(
    data,
    reservation,
    today || reservation.checkIn,
  );
  const canRelease = awaitingRelease && releaseEligibility.allowed;
  const canArrive = reservation.operationalStatus === "ready_for_arrival";
  const canCheckout = reservation.operationalStatus === "checked_in";

  const openReservation = () => {
    onClose();
    router.push(deskHref(`/reservations?reservation=${reservation.id}`));
  };

  const hasUploadedId = Boolean(
    registration?.identification.documentKey ||
      registration?.identification.documentName,
  );

  const openIdDocument = async () => {
    if (!hasUploadedId || openingId) {
      return;
    }
    setOpeningId(true);
    try {
      const { downloadUrl, documentName } =
        await movietelleApi.getStaffIdDocumentDownload(reservation.id);
      window.open(downloadUrl, "_blank", "noopener,noreferrer");
      toast.success("ID document opened", {
        description: documentName,
      });
    } catch (error) {
      toast.error("Unable to open ID document", {
        description: userFacingError(error, "Try again or contact support."),
      });
    } finally {
      setOpeningId(false);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title={`${guest.fullName} · ${reservation.code}`}
      description={`${property.name} · ${room.name}`}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={openReservation}>
            Full reservation
          </Button>
          {canMarkUnderReview ? (
            <Button
              variant="secondary"
              size="sm"
              loading={pendingAction === "review"}
              disabled={pendingAction !== null}
              onClick={() =>
                runLifecycleAction(
                  "review",
                  () => markUnderReview(reservation.id),
                  () => {
                    toast.info("Registration sent for review");
                  },
                  "Could not update review status",
                )
              }
            >
              Mark under review
            </Button>
          ) : null}
          {inIdentityReview ? (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={pendingAction !== null}
                onClick={() => {
                  setRejectNote("");
                  setRejectOpen(true);
                }}
              >
                Request changes
              </Button>
              <Button
                variant="secondary"
                size="sm"
                loading={pendingAction === "approve"}
                disabled={!hasUploadedId || pendingAction !== null}
                title={
                  hasUploadedId
                    ? undefined
                    : "No ID on file. Open the registration or request changes."
                }
                onClick={() =>
                  runLifecycleAction(
                    "approve",
                    () => approveIdentity(reservation.id),
                    () => {
                      toast.success("Identification approved", {
                        description:
                          "Release access when payment and arrival rules are satisfied.",
                      });
                    },
                    "Could not approve identification",
                  )
                }
              >
                Approve identification
              </Button>
            </>
          ) : null}
          {awaitingRelease ? (
            <Button
              variant="secondary"
              size="sm"
              loading={pendingAction === "release"}
              disabled={!canRelease || pendingAction !== null}
              title={
                canRelease ? undefined : releaseEligibility.reasons.join(" ")
              }
              onClick={() =>
                runLifecycleAction(
                  "release",
                  () => releaseAccess(reservation.id),
                  () => {
                    toast.success("Access instructions released", {
                      description:
                        "The guest can now view manual access details.",
                    });
                  },
                  "Could not release access",
                )
              }
            >
              Release access
            </Button>
          ) : null}
          {canArrive ? (
            <Button
              variant="primary"
              size="sm"
              loading={pendingAction === "arrive"}
              disabled={pendingAction !== null}
              onClick={() =>
                runLifecycleAction(
                  "arrive",
                  () => confirmArrival(reservation.id),
                  () => {
                    toast.success("Arrival confirmed", {
                      description: `${guest.fullName} is now checked in. Registration status is unchanged.`,
                    });
                  },
                  "Could not confirm arrival",
                )
              }
            >
              Confirm arrival
            </Button>
          ) : null}
          {canCheckout ? (
            <Button
              variant="primary"
              size="sm"
              loading={pendingAction === "checkout"}
              disabled={pendingAction !== null}
              onClick={() =>
                runLifecycleAction(
                  "checkout",
                  () => completeCheckout(reservation.id),
                  () => {
                    toast.success("Check-out completed");
                  },
                  "Could not complete check-out",
                )
              }
            >
              Complete check-out
            </Button>
          ) : null}
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={reservation.operationalStatus} />
        <Badge tone="primary">
          Registration: {reservation.registrationStatus.replaceAll("_", " ")}
        </Badge>
        <Badge
          tone={reservation.paymentStatus === "paid" ? "success" : "warning"}
        >
          {formatCurrency(reservation.balance)} balance
        </Badge>
      </div>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold text-ink">Guest journey</h3>
          <span className="text-[11px] text-muted">
            {registrationProgress(registration, reservation.registrationStatus)}
            % registered
          </span>
        </div>
        <Progress
          value={registrationProgress(
            registration,
            reservation.registrationStatus,
          )}
        />
        <div className="mt-4 grid grid-cols-2 gap-y-3">
          {steps.map((step) => (
            <div key={step.label} className="flex items-center gap-2 text-xs">
              <span
                className={`flex size-4 items-center justify-center rounded-full ${
                  step.done
                    ? "bg-success/12 text-success"
                    : "bg-canvas text-muted"
                }`}
              >
                {step.done ? (
                  <Check className="size-2.5" strokeWidth={3} aria-hidden />
                ) : (
                  <span className="size-1.5 rounded-full bg-current" />
                )}
              </span>
              <span className={step.done ? "text-ink" : "text-muted"}>
                {step.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6 rounded-card border border-line bg-canvas/40 p-4">
        <h3 className="mb-1 text-xs font-semibold text-ink">Stay details</h3>
        <DetailRow
          icon={<CalendarDays className="size-4" aria-hidden />}
          label="Dates"
          value={`${formatDate(reservation.checkIn)} → ${formatDate(reservation.checkOut)} · ${stayNights(reservation)} nights`}
        />
        <DetailRow
          icon={<MapPin className="size-4" aria-hidden />}
          label="Assignment"
          value={`${property.name} · ${room.name}`}
        />
        <DetailRow
          icon={<UserRound className="size-4" aria-hidden />}
          label="Party"
          value={`${reservation.adults} adults · ${reservation.children} children`}
        />
        <DetailRow
          icon={<Clock className="size-4" aria-hidden />}
          label="Total"
          value={`${formatCurrency(reservation.totalAmount)} · ${reservation.paymentStatus}`}
        />
      </section>

      <section className="mt-6 rounded-card border border-line p-4">
        <h3 className="text-xs font-semibold text-ink">Identity review</h3>
        <p className="mt-1 text-[11px] leading-5 text-muted">
          Compare the uploaded ID with the guest details below. Approve when the
          document matches the booking; request changes if the guest must
          resubmit.
        </p>
        {inIdentityReview ? (
          <Alert tone="info" className="mt-3 text-xs leading-5">
            This registration is waiting for staff ID review.
          </Alert>
        ) : null}
        {identityApproved && !unlocked ? (
          <Alert tone="success" className="mt-3 text-xs leading-5">
            Identification approved. Release access when all property conditions
            are met.
          </Alert>
        ) : null}
      </section>

      <section className="mt-6">
        <h3 className="mb-2 text-xs font-semibold text-ink">Primary guest</h3>
        <div className="rounded-card border border-line p-4 text-[13px] leading-6">
          <p className="font-medium text-ink">
            {registration?.primaryGuest.fullName ?? guest.fullName}
          </p>
          <p className="text-muted">
            {registration?.primaryGuest.email ?? guest.email}
          </p>
          <p className="text-muted">
            {registration?.primaryGuest.phone ?? guest.phone}
          </p>
          <p className="text-muted">
            {registration?.primaryGuest.address ?? guest.address},{" "}
            {registration?.primaryGuest.city ?? guest.city}
          </p>
          {registration?.occupants.length ? (
            <p className="mt-2 text-muted">
              Additional occupants:{" "}
              {registration.occupants.map((item) => item.fullName).join(", ")}
            </p>
          ) : null}
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-control border border-line px-3 py-2.5 text-xs">
          <FileText className="size-4 text-muted" aria-hidden />
          <span className="text-muted">Identification</span>
          <span className="ml-auto font-medium text-ink">
            {registration?.identification.documentName
              ? `${registration.identification.type} · submitted`
              : "Not submitted"}
          </span>
        </div>
        {hasUploadedId ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-2 w-full"
            disabled={openingId}
            onClick={() => void openIdDocument()}
          >
            {openingId ? "Preparing download…" : "View uploaded ID"}
          </Button>
        ) : null}
        {registration?.reviewNote ? (
          <p className="mt-2 text-xs leading-5 text-warning">
            Review note: {registration.reviewNote}
          </p>
        ) : null}
      </section>

      <section className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-semibold text-ink">Manual room access</h3>
          <Badge tone={unlocked ? "success" : "neutral"}>
            {unlocked ? "Unlocked" : "Locked"}
          </Badge>
        </div>
        {unlocked ? (
          <div className="divide-y divide-line rounded-card border border-line">
            {property.accessInstructions.map((instruction) => (
              <div key={instruction.id} className="p-3.5">
                <div className="flex items-center gap-2">
                  <KeyRound className="size-3.5 text-primary" aria-hidden />
                  <p className="text-[13px] font-medium text-ink">
                    {instruction.label}
                  </p>
                </div>
                <p className="mt-1.5 text-xs leading-5 text-muted">
                  {instruction.details}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-card border border-dashed border-line bg-canvas/40 p-4">
            <div className="flex items-center gap-2 text-muted">
              <Lock className="size-4" aria-hidden />
              <p className="text-[13px] font-medium">
                Release conditions not met
              </p>
            </div>
            <ul className="mt-3 space-y-1.5 text-xs leading-5 text-muted">
              {eligibility.reasons.map((reason) => (
                <li key={reason}>• {reason}</li>
              ))}
            </ul>
          </div>
        )}
        <p className="mt-2 text-[11px] leading-5 text-muted">
          Access instructions are released by staff when eligibility checks
          pass.
        </p>
      </section>

      {reservation.checkedInAt ? (
        <section className="mt-6 rounded-control bg-success/8 p-3 text-xs text-success">
          <div className="flex items-center gap-2">
            <CircleCheck className="size-4" aria-hidden />
            Checked in {formatDateTime(reservation.checkedInAt)}
          </div>
        </section>
      ) : null}

      {!registration ? (
        <EmptyState
          className="mt-6 border border-dashed border-line"
          title="No registration record yet"
          description="The guest has not started the pre-arrival form for this booking."
        />
      ) : null}

      <Dialog
        open={rejectOpen}
        onClose={() => {
          if (!rejecting) {
            setRejectOpen(false);
          }
        }}
        title="Request registration changes"
        description="The guest can edit and resubmit their form. This does not check them in or release access."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={rejecting}
              onClick={() => setRejectOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={rejecting || rejectNote.trim().length < 10}
              onClick={() => {
                setRejecting(true);
                void rejectIdentity(reservation.id, rejectNote.trim())
                  .then(() => {
                    setRejectOpen(false);
                    toast.info("Registration returned to guest", {
                      description:
                        "They can update their ID and submit again from the check-in link.",
                    });
                  })
                  .catch((error) => {
                    toast.error("Unable to return registration", {
                      description: userFacingError(error, "Try again shortly."),
                    });
                  })
                  .finally(() => setRejecting(false));
              }}
            >
              {rejecting ? "Sending…" : "Send to guest"}
            </Button>
          </>
        }
      >
        <label
          className="block text-xs font-medium text-ink"
          htmlFor="reject-id-note"
        >
          Note for the guest
        </label>
        <Textarea
          id="reject-id-note"
          className="mt-2 min-h-28"
          value={rejectNote}
          onChange={(event) => setRejectNote(event.target.value)}
          placeholder="Example: The ID photo is unreadable. Please upload a clear photo of your government ID."
        />
        <p className="mt-2 text-[11px] text-muted">
          Minimum 10 characters. Shown on the guest registration form.
        </p>
      </Dialog>
    </Drawer>
  );
}
