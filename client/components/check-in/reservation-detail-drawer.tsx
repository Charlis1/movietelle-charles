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
import { formatDate, formatDateTime, formatStayWindow } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import { fetchStaffIdDocumentDownload } from "@/controllers/guest-controller";
import {
  accessEligibility,
  enrichReservation,
  stayHours,
} from "@/controllers/app-data-queries";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleCheck,
  IdCard,
  KeyRound,
  Lock,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

function LedgerRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-xs">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="min-w-0 truncate text-right font-medium text-ink">
        {value}
      </span>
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
  const completedSteps = steps.filter((step) => step.done).length;
  const journeyPercent = Math.round((completedSteps / steps.length) * 100);

  const unlocked = Boolean(reservation.accessReleasedAt);
  const eligibility = accessEligibility(
    data,
    reservation,
    today || reservation.checkIn,
  );
  const isClosed =
    ["cancelled", "expired", "checked_out"].includes(
      reservation.operationalStatus,
    ) || reservation.bookingStatus === "cancelled";
  const canMarkUnderReview =
    !isClosed && reservation.registrationStatus === "submitted";
  const inIdentityReview =
    !isClosed && reservation.registrationStatus === "under_review";
  const identityApproved = reservation.registrationStatus === "approved";
  const requireIdReview = property.releaseConditions.requireIdentityReviewed;
  const awaitingRelease =
    !isClosed &&
    !unlocked &&
    reservation.operationalStatus !== "ready_for_arrival" &&
    reservation.operationalStatus !== "checked_in" &&
    (requireIdReview
      ? identityApproved && reservation.operationalStatus === "under_review"
      : eligibility.allowed);
  const canRelease = awaitingRelease && eligibility.allowed;
  const canArrive = reservation.operationalStatus === "ready_for_arrival";
  const canCheckout = reservation.operationalStatus === "checked_in";

  const openReservation = () => {
    onClose();
    router.push(deskHref(`/reservations?reservation=${reservation.id}`));
  };

  const hasUploadedId = Boolean(registration?.identification.documentKey);

  const openIdDocument = async () => {
    if (!hasUploadedId || openingId) {
      return;
    }
    setOpeningId(true);
    try {
      const { downloadUrl, documentName } = await fetchStaffIdDocumentDownload(
        reservation.id,
      );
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

  const guestEmail = registration?.primaryGuest.email ?? guest.email;
  const guestPhone = registration?.primaryGuest.phone ?? guest.phone;
  const guestCity = [
    registration?.primaryGuest.city ?? guest.city,
    registration?.primaryGuest.address ?? guest.address,
  ]
    .filter(Boolean)
    .filter((value, index, arr) => arr.indexOf(value) === index)
    .join(", ");
  const occupantsList = registration?.occupants
    .map((item) => item.fullName)
    .filter(Boolean)
    .join(", ");
  const idNotes = registration?.identification.notes?.trim() ?? "";

  const paymentSummary = `${formatCurrency(reservation.totalAmount)} · ${
    reservation.paymentStatus === "paid" ? "Paid" : reservation.paymentStatus
  } · ${formatCurrency(reservation.balance)} balance`;

  const stayDetailsSection = (
    <section className="border-t border-line px-5 py-4">
      <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
        Stay details
      </h3>
      <div className="mt-2 divide-y divide-line/70">
        <LedgerRow
          label="Dates"
          value={`${formatStayWindow(reservation.checkIn, reservation.checkOut)} · ${stayHours(reservation)} hours`}
        />
        <LedgerRow
          label="Party"
          value={`${reservation.adults} adults · ${reservation.children} children`}
        />
        <LedgerRow
          label="Total"
          value={<span className="tabular-nums">{paymentSummary}</span>}
        />
      </div>
    </section>
  );

  const manualAccessSection = (
    <section className="border-t border-line px-5 py-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
          Manual room access
        </h3>
        <Badge variant="flat" tone={unlocked ? "success" : "neutral"}>
          {unlocked ? "Unlocked" : "Locked"}
        </Badge>
      </div>
      {unlocked ? (
        <div className="mt-3 divide-y divide-line rounded-control border border-line bg-canvas/40">
          {property.accessInstructions.map((instruction) => (
            <div key={instruction.id} className="p-3">
              <div className="flex items-center gap-2">
                <KeyRound
                  className="size-3.5 shrink-0 text-primary"
                  aria-hidden
                />
                <p className="text-xs font-medium text-ink">
                  {instruction.label}
                </p>
              </div>
              <p className="mt-1 text-xs leading-5 text-muted">
                {instruction.details}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3 rounded-control border border-dashed border-line bg-canvas/50 p-3.5">
          <div className="flex items-center gap-2 text-ink">
            <Lock className="size-3.5 shrink-0 text-muted" aria-hidden />
            <p className="text-xs font-medium">
              {eligibility.allowed
                ? "Ready for manual release"
                : "Release conditions not met"}
            </p>
          </div>
          {eligibility.reasons.length ? (
            <ul className="mt-2 space-y-1 text-xs leading-5 text-muted">
              {eligibility.reasons.map((reason) => (
                <li key={reason} className="flex items-start gap-1.5">
                  <span aria-hidden>•</span>
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-xs leading-5 text-muted">
              All property conditions are satisfied. Click Release access below
              to unlock room instructions for the guest.
            </p>
          )}
        </div>
      )}
    </section>
  );

  return (
    <Drawer
      open
      onClose={onClose}
      title={guest.fullName}
      titleClassName="font-heading text-xl font-normal tracking-[-0.01em]"
      titleBadge={
        <StatusBadge status={reservation.operationalStatus} variant="flat" />
      }
      description={
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] font-medium text-ink">
            {reservation.code}
          </span>
          <span aria-hidden>·</span>
          <span>
            {property.name} · {room.name}
          </span>
        </span>
      }
      bodyClassName="overflow-y-auto p-0"
      footerClassName="justify-between"
      footer={
        <>
          <button
            type="button"
            onClick={openReservation}
            className="inline-flex items-center gap-0.5 text-xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
          >
            Full reservation
            <ChevronRight className="size-3.5" aria-hidden />
          </button>

          <div className="flex flex-wrap items-center gap-2">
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
                  variant="primary"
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
                  Approve ID
                </Button>
              </>
            ) : null}

            {awaitingRelease ? (
              <Button
                variant="primary"
                size="sm"
                loading={pendingAction === "release"}
                disabled={!canRelease || pendingAction !== null}
                title={canRelease ? undefined : eligibility.reasons.join(" ")}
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
          </div>
        </>
      }
    >
      <section className="px-5 py-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Guest progress
          </h3>
          <span className="text-xs text-muted tabular-nums">
            {completedSteps} of {steps.length} steps
          </span>
        </div>
        <Progress value={journeyPercent} />
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
          {steps.map((step) => (
            <div key={step.label} className="flex items-center gap-2 text-xs">
              {step.done ? (
                <Check
                  className="size-3.5 shrink-0 text-success"
                  strokeWidth={2.5}
                  aria-hidden
                />
              ) : (
                <span
                  className="mx-1 size-1 shrink-0 rounded-full bg-muted/60"
                  aria-hidden
                />
              )}
              <span
                className={step.done ? "font-medium text-ink" : "text-muted"}
              >
                {step.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {reservation.accessPasscode ? (
        <section className="border-t border-line px-5 py-4">
          <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Door lock passcode
          </h3>
          <div className="mt-2.5 divide-y divide-line/70">
            <LedgerRow
              label="Passcode"
              value={
                <span className="font-mono text-sm font-semibold tracking-[0.18em] text-ink">
                  {reservation.accessPasscode}
                </span>
              }
            />
            <LedgerRow
              label="Valid window"
              value={`${formatDateTime(reservation.accessPasscodeValidFrom ?? reservation.checkIn)} – ${formatDateTime(reservation.accessPasscodeValidUntil ?? reservation.checkOut)}`}
            />
            <LedgerRow
              label="Provider"
              value={
                reservation.accessPasscodeProvider === "ttlock"
                  ? "TTLock Smart Gateway"
                  : "Manual"
              }
            />
          </div>
        </section>
      ) : null}

      <section className="border-t border-line px-5 py-4">
        <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
          Identity review
        </h3>

        {inIdentityReview ? (
          <Alert tone="info" className="mt-3 text-xs leading-5">
            Waiting for staff ID review.
          </Alert>
        ) : null}
        {identityApproved && !unlocked ? (
          <Alert tone="success" className="mt-3 text-xs leading-5">
            Identification approved. Release access when all property conditions
            are met.
          </Alert>
        ) : null}

        {!registration ? (
          <EmptyState
            className="mt-3 border border-dashed border-line"
            title="No registration record yet"
            description="The guest has not started the pre-arrival form for this booking."
          />
        ) : (
          <>
            <div className="mt-2.5 divide-y divide-line/70">
              <LedgerRow label="Email" value={guestEmail || "—"} />
              <LedgerRow label="Phone" value={guestPhone || "—"} />
              <LedgerRow label="City" value={guestCity || "—"} />
              {occupantsList ? (
                <LedgerRow label="Occupants" value={occupantsList} />
              ) : null}
            </div>

            <div className="mt-3 flex items-center gap-3 rounded-control border border-line bg-canvas/40 px-3 py-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-control border border-line bg-surface text-muted">
                <IdCard className="size-4" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-ink">
                  {registration.identification.documentName
                    ? `${registration.identification.type} · Submitted`
                    : "Identification not submitted"}
                </p>
                {registration.identification.documentName ? (
                  <p className="truncate font-mono text-[11px] text-muted">
                    {registration.identification.documentName}
                  </p>
                ) : null}
              </div>
              {hasUploadedId ? (
                <button
                  type="button"
                  disabled={openingId}
                  onClick={() => void openIdDocument()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-control px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/8 disabled:opacity-50"
                >
                  {openingId ? "Opening…" : "Open"}
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </button>
              ) : registration.identification.documentName ? (
                <span className="shrink-0 text-[11px] text-muted">
                  No file attached
                </span>
              ) : null}
            </div>

            {idNotes ? (
              <p className="mt-2.5 rounded-control border border-line bg-canvas/40 px-3 py-2 text-xs leading-5 text-muted">
                <span className="font-medium text-ink">Guest ID note:</span>{" "}
                {idNotes}
              </p>
            ) : null}

            {registration.reviewNote ? (
              <p className="mt-2.5 rounded-control border border-warning/30 bg-warning/8 px-3 py-2 text-xs leading-5 text-warning">
                <span className="font-medium">Previous note:</span>{" "}
                {registration.reviewNote}
              </p>
            ) : null}
          </>
        )}
      </section>

      {awaitingRelease ? (
        <>
          {manualAccessSection}
          {stayDetailsSection}
        </>
      ) : (
        <>
          {stayDetailsSection}
          {manualAccessSection}
        </>
      )}

      {reservation.checkedInAt ? (
        <section className="border-t border-line px-5 py-3.5">
          <div className="flex items-center gap-2 rounded-control bg-success/8 px-3 py-2 text-xs font-medium text-success">
            <CircleCheck className="size-4 shrink-0" aria-hidden />
            <span>Checked in {formatDateTime(reservation.checkedInAt)}</span>
          </div>
        </section>
      ) : null}

      <Dialog
        open={rejectOpen}
        onClose={() => {
          if (!rejecting) {
            setRejectOpen(false);
          }
        }}
        title="Request registration changes"
        titleClassName="font-heading text-lg font-normal"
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
