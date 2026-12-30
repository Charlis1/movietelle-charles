"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import { useAppData } from "@/components/providers/app-data-provider";
import { PricingSummary } from "@/components/public/pricing-summary";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { DetailList, DetailRow } from "@/components/ui/detail-list";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { usePublicHref } from "@/hooks/use-public-href";
import {
  formatDate,
  formatDateTime,
  formatTimeLabel,
  hoursBetween,
  normalizeStayTimestamp,
} from "@/lib/dates";
import { snapshotStayUnits } from "@/controllers/stay-pricing";
import { formatCurrency, humanize } from "@/lib/format";
import { fetchPublicBookingConfirmation } from "@/controllers/public-booking-controller";
import type {
  Guest,
  Payment,
  Property,
  Reservation,
  Room,
} from "@/controllers/domain-types";
import {
  ArrowRight,
  BedDouble,
  CalendarDays,
  Check,
  CircleAlert,
  CircleCheck,
  Clock3,
  Copy,
  FileText,
  KeyRound,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  Printer,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type ConfirmationDetails = {
  reservation: Reservation;
  guest: Guest;
  property: Property;
  room: Room;
  payment?: Payment;
  cancellationPolicy?: string;
};

function ConfirmationLoading() {
  return (
    <PublicContainer aria-busy="true" aria-label="Loading booking confirmation">
      <div className="rounded-card border border-success/25 bg-success/8 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-success text-white">
              <Check className="size-6" aria-hidden />
            </span>
            <div>
              <p className="text-[11px] font-semibold tracking-[0.16em] text-success uppercase">
                Payment successful
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-[-0.035em] text-ink sm:text-3xl">
                Your stay is confirmed
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                A confirmation is ready for{" "}
                <Skeleton>Jamie Santos</Skeleton> at{" "}
                <Skeleton>The Courtyard Makati</Skeleton>. Keep this page and
                your guest portal link handy for arrival.
              </p>
            </div>
          </div>
          <div className="rounded-card border border-line bg-surface px-4 py-3 text-right shadow-subtle">
            <p className="text-[10px] tracking-[0.12em] text-muted uppercase">
              Booking reference
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-ink">
              <Skeleton>RES-2026-0001</Skeleton>
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Your stay</CardTitle>
              <Badge tone="success">
                <CircleCheck className="size-3" aria-hidden /> Confirmed
              </Badge>
            </CardHeader>
            <CardBody className="grid gap-5 text-xs leading-6 text-muted sm:grid-cols-2">
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  <MapPin className="size-3.5 text-primary" aria-hidden />
                  <Skeleton>The Courtyard Makati</Skeleton>
                </p>
                <p className="mt-1">
                  <Skeleton>123 Ayala Avenue, Legazpi Village</Skeleton>
                  <br />
                  <Skeleton>Makati, Metro Manila</Skeleton>
                </p>
                <p className="mt-2 flex items-center gap-1.5">
                  <Phone className="size-3.5" aria-hidden />
                  <Skeleton>Alex Rivera · +63 917 555 0101</Skeleton>
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  <CalendarDays className="size-3.5 text-primary" aria-hidden />
                  <Skeleton>Dec 30, 2026 → Dec 30, 2026</Skeleton>
                </p>
                <p className="mt-1">
                  <Skeleton>4 hours · check-in from 14:00, check-out by 18:00</Skeleton>
                </p>
                <p className="mt-2 flex items-center gap-1.5">
                  <Users className="size-3.5" aria-hidden />
                  <Skeleton>2 adults</Skeleton>
                </p>
                <p className="mt-1 flex items-center gap-1.5">
                  <BedDouble className="size-3.5" aria-hidden />
                  Room <Skeleton>Suite 301</Skeleton>
                </p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Guest details</CardTitle>
              <Badge tone="neutral">
                <Skeleton>guest@example.com</Skeleton>
              </Badge>
            </CardHeader>
            <CardBody>
              <DetailList>
                <DetailRow
                  label="Lead guest"
                  value={<Skeleton>Jamie Santos</Skeleton>}
                />
                <DetailRow
                  label="Phone"
                  value={<Skeleton>+63 917 555 0101</Skeleton>}
                />
                <DetailRow
                  label="Address"
                  value={<Skeleton>Makati, Metro Manila, Philippines</Skeleton>}
                />
              </DetailList>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payment</CardTitle>
              <Badge tone="neutral">
                <Skeleton>Paid</Skeleton>
              </Badge>
            </CardHeader>
            <CardBody>
              <DetailList>
                <DetailRow
                  label="Method"
                  value={<Skeleton>GCash</Skeleton>}
                />
                <DetailRow
                  label="Reference"
                  value={
                    <span className="font-mono">
                      <Skeleton>PAY-2026-0001</Skeleton>
                    </span>
                  }
                />
                <DetailRow
                  label="Paid now"
                  value={<Skeleton>₱6,720.00</Skeleton>}
                />
                <DetailRow
                  label="Remaining balance"
                  value={<Skeleton>₱0.00</Skeleton>}
                />
              </DetailList>
            </CardBody>
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card>
            <CardHeader>
              <CardTitle>Price summary</CardTitle>
              <Badge tone="neutral">
                <Skeleton>4 hours</Skeleton>
              </Badge>
            </CardHeader>
            <CardBody className="space-y-2.5 text-xs text-muted">
              <div className="flex items-center justify-between">
                <span>Room subtotal</span>
                <Skeleton className="tabular-nums">₱6,000.00</Skeleton>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-2.5 text-sm font-semibold text-ink">
                <span>Total</span>
                <Skeleton className="tabular-nums">₱6,720.00</Skeleton>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Guest portal</CardTitle>
              <LockKeyhole className="size-3.5 text-muted" aria-hidden />
            </CardHeader>
            <CardBody className="space-y-3">
              <p className="text-xs leading-5 text-muted">
                Use this private link for arrival details and self check-in.
              </p>
              <code className="block break-all rounded-control bg-canvas px-3 py-2 font-mono text-[11px] text-ink">
                <Skeleton>/check-in/loading-guest-portal-token</Skeleton>
              </code>
            </CardBody>
          </Card>
        </aside>
      </div>
    </PublicContainer>
  );
}

function ConfirmationNotFound() {
  const publicHref = usePublicHref();
  return (
    <PublicContainer width="narrow" className="pb-16">
      <Card>
        <EmptyState
          icon={<CircleAlert className="size-4" aria-hidden />}
          title="Confirmation not found"
          description="This confirmation link may be incorrect, or the booking may not have completed. If you were charged, contact the property with your reference."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                href="/check-in"
                className={buttonStyles({ variant: "primary", size: "sm" })}
              >
                Find my booking
              </Link>
              <Link
                href={publicHref("/search")}
                className={buttonStyles({ size: "sm" })}
              >
                Start a new booking
              </Link>
            </div>
          }
        />
      </Card>
    </PublicContainer>
  );
}

function HttpBookingConfirmation({ token }: { token: string }) {
  const [details, setDetails] = useState<
    ConfirmationDetails | null | undefined
  >(undefined);

  useEffect(() => {
    let cancelled = false;
    void fetchPublicBookingConfirmation(token)
      .then((result) => {
        if (cancelled) {
          return;
        }
        if (result.ok) {
          setDetails({
            reservation: result.reservation,
            guest: result.guest,
            property: result.property,
            room: result.room,
            payment: result.payment,
            cancellationPolicy: result.cancellationPolicy,
          });
        } else {
          setDetails(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetails(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (details === undefined) {
    return <ConfirmationLoading />;
  }
  if (!details) {
    return <ConfirmationNotFound />;
  }
  return <ConfirmationContent details={details} />;
}

export function BookingConfirmation({ token }: { token: string }) {
  const { data, ready } = useAppData();

  if (ready) {
    const localReservation = data.reservations.find(
      (item) => item.confirmationToken === token,
    );
    if (localReservation) {
      const guest = data.guests.find(
        (item) => item.id === localReservation.guestId,
      );
      const property = data.properties.find(
        (item) => item.id === localReservation.propertyId,
      );
      const room = data.rooms.find(
        (item) => item.id === localReservation.roomId,
      );
      if (guest && property && room) {
        const payment = data.payments.find(
          (item) => item.reservationId === localReservation.id,
        );
        return (
          <ConfirmationContent
            details={{
              reservation: localReservation,
              guest,
              property,
              room,
              payment,
            }}
          />
        );
      }
    }
  }

  return <HttpBookingConfirmation token={token} />;
}

function ConfirmationContent({ details }: { details: ConfirmationDetails }) {
  const { data } = useAppData();
  const publicHref = usePublicHref();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const { reservation, guest, property, room, payment, cancellationPolicy } =
    details;
  const pricing = reservation.pricingSnapshot;
  const hours = pricing
    ? snapshotStayUnits(pricing).hours
    : hoursBetween(reservation.checkIn, reservation.checkOut);

  const copyPortalLink = async () => {
    const link = `${window.location.origin}/check-in/${reservation.token}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Guest portal link copied");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Could not copy link", {
        description: "Copy the link shown above manually.",
      });
    }
  };

  return (
    <PublicContainer>
      <div className="rounded-card border border-success/25 bg-success/8 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-success text-white">
              <Check className="size-6" aria-hidden />
            </span>
            <div>
              <p className="text-[11px] font-semibold tracking-[0.16em] text-success uppercase">
                Payment successful
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-[-0.035em] text-ink sm:text-3xl">
                Your stay is confirmed
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                A confirmation is ready for {guest?.fullName ?? "your party"} at{" "}
                {property?.name}. Keep this page and your guest portal link
                handy for arrival.
              </p>
            </div>
          </div>
          <div className="rounded-card border border-line bg-surface px-4 py-3 text-right shadow-subtle">
            <p className="text-[10px] tracking-[0.12em] text-muted uppercase">
              Booking reference
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-ink">
              {reservation.code}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Your stay</CardTitle>
              <Badge tone="success">
                <CircleCheck className="size-3" aria-hidden /> Confirmed
              </Badge>
            </CardHeader>
            <CardBody className="grid gap-5 text-xs leading-6 text-muted sm:grid-cols-2">
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  <MapPin className="size-3.5 text-primary" aria-hidden />
                  {property?.name}
                </p>
                <p className="mt-1">
                  {property?.address}
                  <br />
                  {property?.city}, {property?.province}
                </p>
                <p className="mt-2 flex items-center gap-1.5">
                  <Phone className="size-3.5" aria-hidden />
                  {property?.managerName} · {property?.managerPhone}
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  <CalendarDays className="size-3.5 text-primary" aria-hidden />
                  {formatDate(reservation.checkIn)} →{" "}
                  {formatDate(reservation.checkOut)}
                </p>
                <p className="mt-1">
                  {hours} {hours === 1 ? "hour" : "hours"} · check-in from{" "}
                  {formatTimeLabel(
                    normalizeStayTimestamp(reservation.checkIn).slice(11, 16),
                  )}
                  , check-out by{" "}
                  {formatTimeLabel(
                    normalizeStayTimestamp(reservation.checkOut).slice(11, 16),
                  )}
                </p>
                <p className="mt-2 flex items-center gap-1.5">
                  <Users className="size-3.5" aria-hidden />
                  {reservation.adults}{" "}
                  {reservation.adults === 1 ? "adult" : "adults"}
                  {reservation.children
                    ? `, ${reservation.children} ${reservation.children === 1 ? "child" : "children"}`
                    : ""}
                </p>
                <p className="mt-1 flex items-center gap-1.5">
                  <BedDouble className="size-3.5" aria-hidden />
                  Room {room?.name}
                </p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Guest details</CardTitle>
              <Badge tone="neutral">{guest?.email}</Badge>
            </CardHeader>
            <CardBody>
              <DetailList>
                <DetailRow label="Lead guest" value={guest?.fullName ?? "—"} />
                <DetailRow label="Phone" value={guest?.phone ?? "—"} />
                <DetailRow
                  label="Address"
                  value={
                    guest
                      ? `${guest.address}, ${guest.city}, ${guest.country}`
                      : "—"
                  }
                />
                {reservation.additionalGuests.length ? (
                  <DetailRow
                    label="Additional guests"
                    value={reservation.additionalGuests.join(", ")}
                  />
                ) : null}
                {reservation.specialRequests ? (
                  <DetailRow
                    label="Special requests"
                    value={reservation.specialRequests}
                  />
                ) : null}
              </DetailList>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payment</CardTitle>
              <StatusBadge status={reservation.paymentStatus} />
            </CardHeader>
            <CardBody>
              <DetailList>
                <DetailRow
                  label="Method"
                  value={payment ? humanize(payment.method) : "—"}
                />
                <DetailRow
                  label="Reference"
                  value={
                    <span className="font-mono">
                      {payment?.reference ?? "—"}
                    </span>
                  }
                />
                <DetailRow
                  label="Paid at"
                  value={payment ? formatDateTime(payment.paidAt) : "—"}
                />
                <DetailRow
                  label="Paid now"
                  value={formatCurrency(
                    reservation.paymentSnapshot?.amountPaid ??
                      payment?.amount ??
                      0,
                  )}
                />
                <DetailRow
                  label="Remaining balance"
                  value={
                    <span
                      className={
                        reservation.balance > 0
                          ? "text-warning"
                          : "text-success"
                      }
                    >
                      {formatCurrency(reservation.balance)}
                    </span>
                  }
                />
              </DetailList>
              {reservation.balance > 0 ? (
                <p className="mt-3 rounded-control bg-warning/8 px-3 py-2.5 text-[11px] leading-5 text-warning">
                  The remaining balance is payable directly to the property
                  using the method agreed at booking.
                </p>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>What happens next</CardTitle>
            </CardHeader>
            <CardBody className="grid gap-3 text-xs leading-6 text-muted sm:grid-cols-2">
              <p className="flex gap-2">
                <Mail
                  className="mt-1 size-3.5 shrink-0 text-primary"
                  aria-hidden
                />
                Save or copy the guest portal link below for pre-arrival
                registration{guest?.email ? ` (${guest.email})` : ""}.
              </p>
              <p className="flex gap-2">
                <KeyRound
                  className="mt-1 size-3.5 shrink-0 text-primary"
                  aria-hidden
                />
                Complete pre-arrival details and ID upload in the guest portal
                before you arrive.
              </p>
              <p className="flex gap-2">
                <Clock3
                  className="mt-1 size-3.5 shrink-0 text-primary"
                  aria-hidden
                />
                Check-in opens at {property?.checkInTime}. The property manager
                can help with late arrivals.
              </p>
              <p className="flex gap-2">
                <FileText
                  className="mt-1 size-3.5 shrink-0 text-primary"
                  aria-hidden
                />
                {cancellationPolicy ?? data.settings.cancellationPolicy}
              </p>
            </CardBody>
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card>
            <CardHeader>
              <CardTitle>Price summary</CardTitle>
              <Badge tone="neutral">
                {hours} {hours === 1 ? "hour" : "hours"}
              </Badge>
            </CardHeader>
            <CardBody>
              {pricing ? (
                <PricingSummary pricing={pricing} />
              ) : (
                <p className="text-xs text-muted">
                  {formatCurrency(reservation.totalAmount)} total ·{" "}
                  {formatCurrency(reservation.balance)} balance
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Guest portal</CardTitle>
              <LockKeyhole className="size-3.5 text-muted" aria-hidden />
            </CardHeader>
            <CardBody className="space-y-3">
              <p className="text-xs leading-5 text-muted">
                Use this private link for arrival details and self check-in.
              </p>
              <code className="block break-all rounded-control bg-canvas px-3 py-2 font-mono text-[11px] text-ink">
                /check-in/{reservation.token}
              </code>
              <Button
                variant="primary"
                size="lg"
                fullWidth
                onClick={() => void copyPortalLink()}
              >
                {copied ? (
                  <>
                    <Check className="size-4" aria-hidden /> Copied guest link
                  </>
                ) : (
                  <>
                    <Copy className="size-4" aria-hidden /> Copy guest link
                  </>
                )}
              </Button>
              <Link
                href={`/check-in/${reservation.token}`}
                className={buttonStyles({ size: "md", className: "w-full" })}
              >
                Open guest portal <ArrowRight className="size-4" aria-hidden />
              </Link>
            </CardBody>
          </Card>

          <div className="flex flex-col gap-2">
            <Button
              variant="secondary"
              onClick={() => window.print()}
              fullWidth
            >
              <Printer className="size-4" aria-hidden /> Print confirmation
            </Button>
            <Link
              href={publicHref(`/properties/${property?.slug ?? ""}`)}
              className={buttonStyles({
                variant: "ghost",
                size: "md",
                className: "w-full",
              })}
            >
              Back to {property?.name ?? "property"}
            </Link>
          </div>

          <p className="px-1 text-[10px] leading-5 text-muted">
            Booking and payment records are stored in the workspace database.
          </p>
        </aside>
      </div>
    </PublicContainer>
  );
}
