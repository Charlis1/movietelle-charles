"use client";

import { FilterToolbar } from "@/components/admin/filter-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import {
  TableRowsSkeleton,
  WorkspaceTableSkeleton,
} from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useServerList } from "@/hooks/use-server-list";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import { formatDate, formatDateTime, todayISO } from "@/lib/dates";
import { formatCurrency, humanize } from "@/lib/format";
import { fetchReservationsList } from "@/services/http/admin-lists-api";
import {
  accessEligibility,
  enrichReservation,
  stayNights,
} from "@/services/selectors";
import type { Reservation, Room } from "@/types/domain";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  CircleAlert,
  Clipboard,
  Copy,
  ExternalLink,
  FileText,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { DetailRow as DetailLine } from "@/components/ui/detail-list";
import { DataEmptyState, ListErrorState } from "@/components/ui/empty-state";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { useActiveOrganizationSlug } from "@/services/http/organization-headers";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

const statusTabs = [
  { value: "all", label: "All" },
  { value: "attention", label: "Needs attention" },
  { value: "upcoming", label: "Upcoming" },
  { value: "in_house", label: "In house" },
  { value: "completed", label: "Completed" },
];

function maskId(value: string): string {
  if (value.length <= 4) {
    return "••••";
  }
  return `•••• ${value.slice(-4)}`;
}

function paymentTextTone(status: string): string {
  switch (status) {
    case "partial":
    case "pending":
      return "text-warning";
    case "overdue":
      return "text-danger";
    case "refunded":
      return "text-muted";
    default:
      return "text-ink";
  }
}

function registrationTextTone(status: string): string {
  switch (status) {
    case "under_review":
      return "text-warning";
    case "submitted":
      return "text-primary";
    case "not_started":
    case "in_progress":
      return "text-muted";
    default:
      return "text-ink";
  }
}

function canReassignStay(status: string): boolean {
  return !["checked_in", "checked_out", "cancelled", "expired"].includes(
    status,
  );
}

function ReservationStayEditDialog({
  open,
  reservation,
  rooms,
  onClose,
  onSave,
}: {
  open: boolean;
  reservation: Reservation;
  rooms: Room[];
  onClose: () => void;
  onSave: (input: {
    checkIn: string;
    checkOut: string;
    roomId: string;
  }) => Promise<void>;
}) {
  const [checkIn, setCheckIn] = useState(reservation.checkIn);
  const [checkOut, setCheckOut] = useState(reservation.checkOut);
  const [roomId, setRoomId] = useState(reservation.roomId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const propertyRooms = rooms.filter(
    (room) => room.propertyId === reservation.propertyId,
  );

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!saving) {
          onClose();
        }
      }}
      title="Edit stay dates and room"
      description="Availability is re-checked on the server. Totals and balances update from the selected room rate."
      footer={
        <>
          <Button
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={saving}
            onClick={() => {
              setSaving(true);
              setError(null);
              void onSave({ checkIn, checkOut, roomId })
                .then(() => onClose())
                .catch((cause) => {
                  setError(userFacingError(cause, "Unable to save this stay."));
                })
                .finally(() => setSaving(false));
            }}
          >
            {saving ? "Saving…" : "Save stay"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Check-in" htmlFor="stay-check-in" required>
          <Input
            id="stay-check-in"
            type="date"
            value={checkIn}
            onChange={(event) => setCheckIn(event.target.value)}
          />
        </Field>
        <Field label="Check-out" htmlFor="stay-check-out" required>
          <Input
            id="stay-check-out"
            type="date"
            value={checkOut}
            onChange={(event) => setCheckOut(event.target.value)}
          />
        </Field>
        <Field
          label="Room"
          htmlFor="stay-room"
          className="sm:col-span-2"
          required
        >
          <Select
            id="stay-room"
            value={roomId}
            onChange={(event) => setRoomId(event.target.value)}
          >
            {propertyRooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name} · {formatCurrency(room.ratePerNight)}/night
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {error ? (
        <p className="mt-3 text-xs leading-5 text-danger">{error}</p>
      ) : null}
    </Dialog>
  );
}

export function ReservationsView({
  initialReservationId,
}: {
  initialReservationId?: string;
}) {
  const { data, ready, cancelReservation, reassignReservationStay } =
    useAppData();
  const deskHref = useHostDeskHref();
  const queryClient = useQueryClient();
  const { selectedPropertyId } = usePropertyFilter();
  const todayValue = useToday();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialReservationId ?? null,
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [editStayOpen, setEditStayOpen] = useState(false);

  useEffect(() => {
    if (!initialReservationId) {
      return;
    }
    const timer = window.setTimeout(() => {
      setSelectedId(initialReservationId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialReservationId]);

  const activeHostSlug = useActiveOrganizationSlug();
  const listResetKey = `${activeHostSlug}|${query}|${status}|${selectedPropertyId}|${todayValue}`;
  const list = useServerList({
    enabled: ready,
    resetKey: listResetKey,
    queryKey: [
      "admin-list",
      "reservations",
      activeHostSlug,
      query,
      status,
      selectedPropertyId,
      todayValue,
    ],
    fetchPage: (page, pageSize) =>
      fetchReservationsList({
        page,
        pageSize,
        query,
        status,
        propertyId: selectedPropertyId,
        today: todayValue || todayISO(),
      }),
  });

  const selected = useMemo(
    () =>
      selectedId
        ? data.reservations
            .filter((reservation) => reservation.id === selectedId)
            .map((reservation) => enrichReservation(data, reservation))[0]
        : undefined,
    [data, selectedId],
  );

  const copyGuestLink = async () => {
    if (!selected) {
      return;
    }
    const url = `${window.location.origin}/check-in/${selected.reservation.token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Guest link copied", {
        description: "The booking-token link is ready to share.",
      });
    } catch {
      toast.error("Could not copy link", {
        description: "Clipboard access is unavailable in this browser.",
      });
    }
  };

  if (!ready || !todayValue) {
    return <WorkspaceTableSkeleton label="Loading reservations" />;
  }

  const eligibility = selected
    ? accessEligibility(data, selected.reservation, todayValue)
    : null;
  const reservationActivities = selected
    ? data.activities
        .filter((item) => item.reservationId === selected.reservation.id)
        .slice(0, 5)
    : [];
  const payment = selected
    ? data.payments.find(
        (item) => item.reservationId === selected.reservation.id,
      )
    : undefined;

  return (
    <div className="flex flex-1 flex-col bg-canvas">
      <PageHeader
        variant="full-bleed"
        eyebrow="Operations"
        title="Reservations"
        actions={
          <Link
            href={deskHref("/admin/check-in")}
            className={buttonStyles({
              variant: "outline",
              size: "sm",
              className: "text-xs",
            })}
          >
            Check-in queue <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        }
      />

      <FilterToolbar
        tabListLabel="Reservation status filters"
        value={status}
        onChange={setStatus}
        tabs={statusTabs}
      >
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search code, guest, room…"
          aria-label="Search reservations"
          className="w-full lg:w-72"
          inputClassName="h-8 pl-8 text-base sm:text-xs"
        />
      </FilterToolbar>

      {list.error ? (
        <div className="border-b border-line bg-surface px-6 py-8 sm:px-7">
          <ListErrorState
            title="Could not load reservations"
            error={list.error}
            fallbackDescription="Something went wrong while fetching reservations."
            onRetry={() => void list.refetch()}
          />
        </div>
      ) : list.isPending ? (
        <TableRowsSkeleton />
      ) : list.totalItems ? (
        <>
          <Table variant="full-bleed">
            <Thead>
              <tr>
                <Th>Guest</Th>
                <Th>Reservation</Th>
                <Th>Stay</Th>
                <Th>Payment</Th>
                <Th>Registration</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </Thead>
            <Tbody>
              {list.items.map(
                ({ reservation, guest, property, room, registration }) => {
                  const guestName = guest?.fullName?.trim() ?? "";
                  const guestEmail = guest?.email?.trim() ?? "";
                  const propertyRoom = [property?.name, room?.name]
                    .map((value) => value?.trim())
                    .filter((value): value is string => Boolean(value))
                    .join(" ·");
                  const hasBalance =
                    typeof reservation.balance === "number" &&
                    Number.isFinite(reservation.balance);

                  return (
                    <Tr key={reservation.id}>
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            name={guestName || "Guest"}
                            size="sm"
                            className="shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p
                              title={guestName || undefined}
                              className="max-w-[260px] truncate text-[13px] font-medium text-ink"
                            >
                              {guestName || "—"}
                            </p>
                            <p
                              title={guestEmail || undefined}
                              className="max-w-[260px] truncate text-[11px] text-muted"
                            >
                              {guestEmail || "—"}
                            </p>
                          </div>
                        </div>
                      </Td>
                      <Td>
                        <p className="font-mono text-xs font-medium whitespace-nowrap text-ink tabular-nums">
                          {reservation.code?.trim() || "—"}
                        </p>
                        <p
                          title={propertyRoom || undefined}
                          className="mt-0.5 max-w-[280px] truncate text-[11px] text-muted"
                        >
                          {propertyRoom || "—"}
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <p className="text-[13px] text-ink tabular-nums">
                          {reservation.checkIn
                            ? formatDate(reservation.checkIn)
                            : "—"}
                        </p>
                        <p className="text-[11px] text-muted tabular-nums">
                          {stayNights(reservation)} nights
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <p
                          className={`text-[13px] font-medium ${paymentTextTone(reservation.paymentStatus)}`}
                        >
                          {humanize(reservation.paymentStatus)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                          {hasBalance
                            ? `${formatCurrency(reservation.balance)} balance`
                            : "—"}
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <p
                          className={`text-[13px] font-medium ${registrationTextTone(reservation.registrationStatus)}`}
                        >
                          {humanize(reservation.registrationStatus)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {registration?.identification.documentName
                            ? "ID submitted"
                            : "No ID document"}
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <StatusBadge
                          status={reservation.operationalStatus}
                          variant="flat"
                        />
                      </Td>
                      <Td className="text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedId(reservation.id)}
                          className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
                        >
                          Inspect
                          <ChevronRight className="size-3.5" aria-hidden />
                        </button>
                      </Td>
                    </Tr>
                  );
                },
              )}
            </Tbody>
          </Table>
          <Pagination
            variant="full-bleed"
            page={list.page}
            totalPages={list.totalPages}
            totalItems={list.totalItems}
            pageSize={list.pageSize}
            rangeStart={list.rangeStart}
            rangeEnd={list.rangeEnd}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            label="Reservation pagination"
          />
        </>
      ) : (
        <div className="border-b border-line bg-surface px-6 py-10 sm:px-7">
          <DataEmptyState
            hasFilters={Boolean(query.trim()) || status !== "all"}
            onResetFilters={() => {
              setQuery("");
              setStatus("all");
            }}
            emptyIcon={<CalendarDays className="size-4" aria-hidden />}
            emptyTitle="No reservations yet"
            emptyDescription="New bookings will appear here once guests complete checkout."
            filteredIcon={<Search className="size-4" aria-hidden />}
            filteredTitle="No reservations match"
            filteredDescription="Adjust the filters or search for a different booking reference or guest."
          />
        </div>
      )}

      <Dialog
        open={Boolean(selected)}
        onClose={() => {
          setSelectedId(null);
          setConfirmCancel(false);
        }}
        title={
          selected
            ? `${selected.reservation.code} · ${selected.guest.fullName}`
            : "Reservation"
        }
        description={
          selected
            ? `${selected.property.name} · ${selected.room.name}`
            : undefined
        }
        size="lg"
        footer={
          selected ? (
            <>
              <Button variant="ghost" size="sm" onClick={copyGuestLink}>
                <Copy className="size-3.5" aria-hidden />
                Copy guest link
              </Button>
              <Link
                href={`/check-in/${selected.reservation.token}`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonStyles({ size: "sm" })}
              >
                Guest view <ExternalLink className="size-3.5" aria-hidden />
              </Link>
              {selected.reservation.confirmationToken ? (
                <Link
                  href={`/booking/confirmation/${selected.reservation.confirmationToken}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonStyles({ size: "sm" })}
                >
                  Confirmation
                  <ExternalLink className="size-3.5" aria-hidden />
                </Link>
              ) : null}
              {!["cancelled", "checked_in", "checked_out", "expired"].includes(
                selected.reservation.operationalStatus,
              ) ? (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setConfirmCancel(true)}
                >
                  Cancel booking
                </Button>
              ) : null}
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selected.reservation.operationalStatus} />
              <StatusBadge status={selected.reservation.lifecycleStatus} />
              <Badge tone="primary">
                Registration:{""}
                {selected.reservation.registrationStatus.replaceAll("_", "")}
              </Badge>
              <Badge
                tone={
                  selected.reservation.accessReleasedAt ? "success" : "neutral"
                }
              >
                {selected.reservation.accessReleasedAt
                  ? "Access unlocked"
                  : "Access locked"}
              </Badge>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <section className="rounded-card border border-line bg-canvas/40 p-4">
                <h3 className="mb-1 flex items-center gap-2 text-xs font-semibold text-ink">
                  <UserRound className="size-3.5 text-primary" aria-hidden />
                  Guest
                </h3>
                <DetailLine
                  label="Primary"
                  value={
                    selected.registration?.primaryGuest.fullName ??
                    selected.guest.fullName
                  }
                />
                <DetailLine
                  label="Contact"
                  value={
                    selected.registration?.primaryGuest.phone ??
                    selected.guest.phone
                  }
                />
                <DetailLine
                  label="Email"
                  value={
                    selected.registration?.primaryGuest.email ??
                    selected.guest.email
                  }
                />
                <DetailLine
                  label="ID on file"
                  value={
                    selected.registration?.identification.documentName
                      ? `${selected.registration.identification.type} · ${maskId(selected.registration.identification.number)}`
                      : "Not submitted"
                  }
                />
              </section>
              <section className="rounded-card border border-line bg-canvas/40 p-4">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <CalendarDays
                      className="size-3.5 text-primary"
                      aria-hidden
                    />
                    Stay
                  </h3>
                  {canReassignStay(selected.reservation.operationalStatus) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditStayOpen(true)}
                    >
                      Edit stay
                    </Button>
                  ) : null}
                </div>
                <DetailLine
                  label="Dates"
                  value={`${formatDate(selected.reservation.checkIn)} → ${formatDate(selected.reservation.checkOut)}`}
                />
                <DetailLine label="Room" value={selected.room.name} />
                <DetailLine
                  label="Nights"
                  value={stayNights(selected.reservation)}
                />
                <DetailLine
                  label="Party"
                  value={`${selected.reservation.adults} adults · ${selected.reservation.children} children`}
                />
                <DetailLine
                  label="Total"
                  value={formatCurrency(selected.reservation.totalAmount)}
                />
                <DetailLine
                  label="Balance"
                  value={formatCurrency(selected.reservation.balance)}
                />
              </section>
            </div>

            <section className="rounded-card border border-line p-4">
              <h3 className="mb-1 flex items-center gap-2 text-xs font-semibold text-ink">
                <Clipboard className="size-3.5 text-primary" aria-hidden />
                Payment & registration
              </h3>
              <DetailLine
                label="Payment"
                value={
                  payment
                    ? `${humanize(payment.method)} · ${formatCurrency(payment.amount)} · ${payment.reference}`
                    : "No payment record"
                }
              />
              <DetailLine
                label="Paid at"
                value={payment ? formatDateTime(payment.paidAt) : "—"}
              />
              <DetailLine
                label="Form status"
                value={humanize(selected.reservation.registrationStatus)}
              />
              <DetailLine
                label="Lifecycle"
                value={humanize(selected.reservation.lifecycleStatus)}
              />
              {selected.reservation.pricingSnapshot ? (
                <DetailLine
                  label="Pricing snapshot"
                  value={`${selected.reservation.pricingSnapshot.nights} nights · ${formatCurrency(selected.reservation.pricingSnapshot.total)} total · ${formatCurrency(selected.reservation.pricingSnapshot.dueNow)} due now`}
                />
              ) : null}
              {selected.reservation.confirmationToken ? (
                <DetailLine
                  label="Confirmation"
                  value={
                    <Link
                      href={`/booking/confirmation/${selected.reservation.confirmationToken}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline"
                    >
                      Open customer view
                    </Link>
                  }
                />
              ) : null}
              {selected.reservation.additionalGuests.length ? (
                <DetailLine
                  label="Additional guests"
                  value={selected.reservation.additionalGuests.join(",")}
                />
              ) : null}
              {selected.reservation.specialRequests ? (
                <DetailLine
                  label="Special requests"
                  value={selected.reservation.specialRequests}
                />
              ) : null}
            </section>

            <section className="rounded-card border border-line p-4">
              <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink">
                {selected.reservation.accessReleasedAt ? (
                  <KeyRound className="size-3.5 text-success" aria-hidden />
                ) : (
                  <Lock className="size-3.5 text-muted" aria-hidden />
                )}
                Manual access
              </h3>
              {selected.reservation.accessReleasedAt ? (
                <ul className="space-y-2">
                  {selected.property.accessInstructions.map((instruction) => (
                    <li
                      key={instruction.id}
                      className="rounded-control bg-canvas/60 px-3 py-2 text-xs leading-5 text-muted"
                    >
                      <span className="font-medium text-ink">
                        {instruction.label}:
                      </span>
                      {""}
                      {instruction.details}
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="space-y-1.5 text-xs leading-5 text-muted">
                  {eligibility?.reasons.map((reason) => (
                    <li key={reason}>• {reason}</li>
                  ))}
                </ul>
              )}
              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
                <ShieldCheck className="size-3.5 text-success" aria-hidden />
                Frontend checks never replace server authorization.
              </p>
            </section>

            {reservationActivities.length ? (
              <section>
                <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink">
                  <FileText className="size-3.5 text-primary" aria-hidden />
                  Recent activity
                </h3>
                <div className="divide-y divide-line rounded-card border border-line">
                  {reservationActivities.map((item) => (
                    <div key={item.id} className="px-3.5 py-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-medium text-ink">
                          {item.title}
                        </p>
                        <span className="shrink-0 text-[10px] text-muted">
                          {formatDateTime(item.at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-5 text-muted">
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      {selected ? (
        <ReservationStayEditDialog
          key={`${selected.reservation.id}-${editStayOpen ? "open" : "closed"}`}
          open={editStayOpen}
          reservation={selected.reservation}
          rooms={data.rooms}
          onClose={() => setEditStayOpen(false)}
          onSave={async (input) => {
            await reassignReservationStay(selected.reservation.id, input);
            await queryClient.invalidateQueries({
              queryKey: ["admin-list", "reservations"],
            });
            toast.success("Stay updated", {
              description:
                "Dates, room, and pricing were saved after an availability check.",
            });
          }}
        />
      ) : null}

      <ConfirmationDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Cancel this reservation?"
        description="The reservation is marked cancelled. Process refunds separately through your payment provider."
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        onConfirm={() => {
          if (!selected) {
            return;
          }
          void cancelReservation(selected.reservation.id)
            .then(() => {
              setConfirmCancel(false);
              setSelectedId(null);
              toast.success("Reservation cancelled", {
                description: `${selected.reservation.code} is now marked cancelled.`,
              });
            })
            .catch((error) => {
              toast.error("Could not cancel reservation", {
                description: userFacingError(error, "Try again shortly."),
              });
            });
        }}
      >
        <div className="flex items-start gap-2.5 rounded-control border border-danger/20 bg-danger/8 p-3.5">
          <CircleAlert
            className="mt-0.5 size-4 shrink-0 text-danger"
            aria-hidden
          />
          <p className="text-xs leading-5 text-ink">
            The booking will be marked cancelled and removed from active
            operations. Guest access details will no longer be shareable.
          </p>
        </div>
      </ConfirmationDialog>
    </div>
  );
}
