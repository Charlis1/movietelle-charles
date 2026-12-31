"use client";

import { FilterToolbar } from "@/components/admin/filter-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { ReservationCreateDialog } from "@/components/reservations/reservation-create-dialog";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Drawer, DrawerLedgerRow, DrawerSection } from "@/components/ui/drawer";
import { Field } from "@/components/ui/field";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { TableRowsSkeleton } from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useReservationsList } from "@/hooks/use-admin-lists";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import {
  formatDate,
  formatDateTime,
  formatStayWindow,
  hoursBetween,
  normalizeStayTimestamp,
} from "@/lib/dates";
import { formatCurrency, humanize } from "@/lib/format";
import {
  accessEligibility,
  enrichReservation,
  stayHours,
} from "@/controllers/app-data-queries";
import type { Reservation, Room, RoomType } from "@/controllers/domain-types";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  CircleAlert,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  Plus,
  Search,
} from "lucide-react";
import { DataEmptyState, ListErrorState } from "@/components/ui/empty-state";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";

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
  roomTypes,
  minimumHours,
  onClose,
  onSave,
}: {
  open: boolean;
  reservation: Reservation;
  rooms: Room[];
  roomTypes: RoomType[];
  minimumHours: number;
  onClose: () => void;
  onSave: (input: {
    checkIn: string;
    checkOut: string;
    roomId: string;
  }) => Promise<void>;
}) {
  const [checkIn, setCheckIn] = useState(
    normalizeStayTimestamp(reservation.checkIn),
  );
  const [checkOut, setCheckOut] = useState(
    normalizeStayTimestamp(reservation.checkOut),
  );
  const [roomId, setRoomId] = useState(reservation.roomId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const propertyRooms = rooms.filter(
    (room) => room.propertyId === reservation.propertyId,
  );
  const isDirty =
    checkIn !== normalizeStayTimestamp(reservation.checkIn) ||
    checkOut !== normalizeStayTimestamp(reservation.checkOut) ||
    roomId !== reservation.roomId;

  const rateForRoom = (room: Room) => {
    const rt = roomTypes.find((entry) => entry.id === room.roomTypeId);
    return rt?.baseRate ?? room.ratePerNight;
  };

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    if (!isDirty || saving) {
      return;
    }
    if (!checkIn || !checkOut) {
      setError("Choose both check-in and check-out dates.");
      return;
    }
    if (checkOut <= checkIn) {
      setError("Check-out must be after check-in.");
      return;
    }
    setSaving(true);
    setError(null);
    void onSave({ checkIn, checkOut, roomId })
      .then(() => onClose())
      .catch((cause) => {
        setError(userFacingError(cause, "Unable to save this stay."));
      })
      .finally(() => setSaving(false));
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!saving) {
          onClose();
        }
      }}
      title="Edit stay times and room"
      titleClassName="font-heading text-xl font-normal"
      headerMeta={
        <span className="text-[11px] text-muted">
          Required fields marked with <span className="text-danger">*</span>
        </span>
      }
      description="Availability is re-checked on the server. Totals and balances update from the selected room category rate."
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="stay-edit-form"
            variant="primary"
            size="sm"
            loading={saving}
            disabled={saving || !isDirty}
          >
            {saving ? "Saving…" : "Save stay"}
          </Button>
        </>
      }
    >
      <form id="stay-edit-form" onSubmit={handleSave} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Check-in" htmlFor="stay-check-in" required>
            <Input
              id="stay-check-in"
              type="datetime-local"
              step={3600}
              value={checkIn}
              onChange={(event) => setCheckIn(event.target.value)}
            />
          </Field>
          <Field label="Check-out" htmlFor="stay-check-out" required>
            <Input
              id="stay-check-out"
              type="datetime-local"
              step={3600}
              min={checkIn || undefined}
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
              {propertyRooms.map((room) => {
                const unavailable =
                  room.id !== reservation.roomId &&
                  (room.status === "maintenance" || room.status === "blocked");
                return (
                  <option key={room.id} value={room.id} disabled={unavailable}>
                    {room.name} · {formatCurrency(rateForRoom(room))}/hour
                    {unavailable ? ` (${room.status})` : ""}
                  </option>
                );
              })}
            </Select>
          </Field>
        </div>
        <p className="mt-3 text-xs text-muted">
          {hoursBetween(checkIn, checkOut)} hours · Minimum {minimumHours} hours
        </p>
        {error ? (
          <p className="mt-3 text-xs leading-5 text-danger">{error}</p>
        ) : null}
      </form>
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
  const { isAdminOrOwner } = useActiveOrganizationRole();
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
  const [cancelling, setCancelling] = useState(false);
  const [editStayOpen, setEditStayOpen] = useState(false);
  const [createBookingOpen, setCreateBookingOpen] = useState(false);

  useEffect(() => {
    if (!initialReservationId) {
      return;
    }
    const timer = window.setTimeout(() => {
      setSelectedId(initialReservationId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialReservationId]);

  const list = useReservationsList({
    enabled: ready,
    query,
    status,
    selectedPropertyId,
    todayValue,
  });

  const selected = useMemo(() => {
    if (!selectedId) {
      return undefined;
    }
    const fromSnapshot = data.reservations
      .filter((reservation) => reservation.id === selectedId)
      .map((reservation) => enrichReservation(data, reservation))[0];
    if (fromSnapshot) {
      return fromSnapshot;
    }
    const fromList = list.items.find(
      (item) => item.reservation.id === selectedId,
    );
    if (!fromList) {
      return undefined;
    }
    return {
      reservation: fromList.reservation,
      guest: fromList.guest,
      property: fromList.property,
      room: fromList.room,
      registration: fromList.registration,
    };
  }, [data, list.items, selectedId]);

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

  const isLoading = !ready || !todayValue;

  const eligibility =
    !isLoading && selected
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
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy={isLoading || undefined}
      aria-label={isLoading ? "Loading reservations" : undefined}
    >
      <PageHeader
        variant="full-bleed"
        eyebrow="Operations"
        title="Reservations"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isAdminOrOwner ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setCreateBookingOpen(true)}
                disabled={!data.rooms.length}
                className="text-xs"
              >
                <Plus className="size-3.5" aria-hidden />
                New booking
              </Button>
            ) : null}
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
          </div>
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
      ) : isLoading || list.isPending ? (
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
                    .join(" · ");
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
                          {stayHours(reservation)} hours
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
            emptyDescription="New bookings will appear here once guests complete checkout or staff record a walk-in stay."
            emptyAction={
              isAdminOrOwner && data.rooms.length ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setCreateBookingOpen(true)}
                >
                  <Plus className="size-3.5" aria-hidden />
                  New booking
                </Button>
              ) : undefined
            }
            filteredIcon={<Search className="size-4" aria-hidden />}
            filteredTitle="No reservations match"
            filteredDescription="Adjust the filters or search for a different booking reference or guest."
          />
        </div>
      )}

      <Drawer
        open={Boolean(selected)}
        onClose={() => {
          setSelectedId(null);
          setConfirmCancel(false);
        }}
        title={selected ? selected.guest.fullName : "Reservation"}
        titleClassName="font-heading text-xl font-normal"
        titleBadge={
          selected ? (
            <StatusBadge
              status={selected.reservation.operationalStatus}
              variant="flat"
            />
          ) : undefined
        }
        description={
          selected ? (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[11px] font-medium text-ink">
                {selected.reservation.code}
              </span>
              <span aria-hidden>·</span>
              <span>
                {selected.property.name} · {selected.room.name}
              </span>
            </span>
          ) : undefined
        }
        bodyClassName="overflow-y-auto p-0"
        footerClassName="justify-between"
        footer={
          selected ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={copyGuestLink}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-ink"
                >
                  <Copy className="size-3.5" aria-hidden />
                  Copy link
                </button>
                <Link
                  href={`/check-in/${selected.reservation.token}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-ink"
                >
                  Guest view
                  <ExternalLink className="size-3.5" aria-hidden />
                </Link>
              </div>
              {isAdminOrOwner &&
              !["cancelled", "checked_in", "checked_out", "expired"].includes(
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
          <>
            {["cancelled", "expired"].includes(
              selected.reservation.operationalStatus,
            ) ? (
              <DrawerSection first>
                <Alert tone="danger" className="text-xs leading-5">
                  This booking is{" "}
                  {selected.reservation.operationalStatus === "cancelled"
                    ? "cancelled"
                    : "expired"}
                  . Stay edits and room access release are disabled.
                </Alert>
              </DrawerSection>
            ) : null}

            <DrawerSection
              title="Stay"
              first={
                !["cancelled", "expired"].includes(
                  selected.reservation.operationalStatus,
                )
              }
              action={
                isAdminOrOwner &&
                canReassignStay(selected.reservation.operationalStatus) ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditStayOpen(true)}
                  >
                    Edit stay
                  </Button>
                ) : undefined
              }
            >
              <div className="divide-y divide-line/70">
                <DrawerLedgerRow
                  label="Dates"
                  value={`${formatStayWindow(selected.reservation.checkIn, selected.reservation.checkOut)} · ${stayHours(selected.reservation)} hours`}
                />
                <DrawerLedgerRow label="Room" value={selected.room.name} />
                <DrawerLedgerRow
                  label="Party"
                  value={`${selected.reservation.adults} adults · ${selected.reservation.children} children`}
                />
                <DrawerLedgerRow
                  label="Total"
                  value={
                    <span className="tabular-nums">
                      {formatCurrency(selected.reservation.totalAmount)}
                    </span>
                  }
                />
                <DrawerLedgerRow
                  label="Balance"
                  emphasize={selected.reservation.balance > 0}
                  value={
                    <span className="tabular-nums">
                      {formatCurrency(selected.reservation.balance)}
                    </span>
                  }
                />
                {selected.reservation.additionalGuests.length ? (
                  <DrawerLedgerRow
                    label="Additional guests"
                    value={selected.reservation.additionalGuests.join(", ")}
                  />
                ) : null}
              </div>
              {selected.reservation.specialRequests ? (
                <p className="mt-3 rounded-control border border-line bg-canvas/40 px-3 py-2 text-xs leading-5 text-muted">
                  <span className="font-medium text-ink">
                    Special requests:
                  </span>{" "}
                  {selected.reservation.specialRequests}
                </p>
              ) : null}
            </DrawerSection>

            <DrawerSection title="Guest & registration">
              <div className="divide-y divide-line/70">
                <DrawerLedgerRow
                  label="Primary"
                  value={
                    selected.registration?.primaryGuest.fullName ??
                    selected.guest.fullName
                  }
                />
                <DrawerLedgerRow
                  label="Contact"
                  value={
                    selected.registration?.primaryGuest.phone ??
                    selected.guest.phone
                  }
                />
                <DrawerLedgerRow
                  label="Email"
                  value={
                    selected.registration?.primaryGuest.email ??
                    selected.guest.email
                  }
                />
                <DrawerLedgerRow
                  label="ID on file"
                  value={
                    selected.registration?.identification.documentName
                      ? `${selected.registration.identification.type} · ${maskId(selected.registration.identification.number)}`
                      : "Not submitted"
                  }
                />
                <DrawerLedgerRow
                  label="Form status"
                  value={humanize(selected.reservation.registrationStatus)}
                />
                <DrawerLedgerRow
                  label="Lifecycle"
                  value={humanize(selected.reservation.lifecycleStatus)}
                />
              </div>
            </DrawerSection>

            <DrawerSection title="Payment">
              <div className="divide-y divide-line/70">
                <DrawerLedgerRow
                  label="Payment"
                  value={
                    payment ? (
                      <span className="tabular-nums">
                        {humanize(payment.method)} ·{" "}
                        {formatCurrency(payment.amount)} ·{" "}
                        <span className="font-mono text-[11px]">
                          {payment.reference}
                        </span>
                      </span>
                    ) : (
                      "No payment record"
                    )
                  }
                />
                <DrawerLedgerRow
                  label="Paid at"
                  value={payment ? formatDateTime(payment.paidAt) : "—"}
                />
                {selected.reservation.pricingSnapshot ? (
                  <DrawerLedgerRow
                    label="Pricing snapshot"
                    value={
                      <span className="tabular-nums">
                        {selected.reservation.pricingSnapshot.hours} hours ·{" "}
                        {formatCurrency(
                          selected.reservation.pricingSnapshot.total,
                        )}{" "}
                        ·{" "}
                        {formatCurrency(
                          selected.reservation.pricingSnapshot.dueNow,
                        )}{" "}
                        due now
                      </span>
                    }
                  />
                ) : null}
                {selected.reservation.confirmationToken ? (
                  <DrawerLedgerRow
                    label="Confirmation"
                    value={
                      <Link
                        href={`/booking/confirmation/${selected.reservation.confirmationToken}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        Open customer view
                        <ArrowUpRight className="size-3" aria-hidden />
                      </Link>
                    }
                  />
                ) : null}
              </div>
            </DrawerSection>

            {!["cancelled", "expired"].includes(
              selected.reservation.operationalStatus,
            ) ? (
              <DrawerSection
                title="Manual access"
                action={
                  <Badge
                    variant="flat"
                    tone={
                      selected.reservation.accessReleasedAt
                        ? "success"
                        : "neutral"
                    }
                  >
                    {selected.reservation.accessReleasedAt
                      ? "Unlocked"
                      : "Locked"}
                  </Badge>
                }
              >
                {selected.reservation.accessReleasedAt ? (
                  <div className="divide-y divide-line rounded-control border border-line bg-canvas/40">
                    {selected.property.accessInstructions.map((instruction) => (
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
                  <div className="rounded-control border border-dashed border-line bg-canvas/50 p-3.5">
                    <div className="flex items-center gap-2 text-ink">
                      <Lock
                        className="size-3.5 shrink-0 text-muted"
                        aria-hidden
                      />
                      <p className="text-xs font-medium">
                        Release conditions not met
                      </p>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs leading-5 text-muted">
                      {eligibility?.reasons.map((reason) => (
                        <li key={reason} className="flex items-start gap-1.5">
                          <span aria-hidden>•</span>
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </DrawerSection>
            ) : null}

            {reservationActivities.length ? (
              <DrawerSection title="Recent activity">
                <div className="divide-y divide-line rounded-control border border-line bg-surface">
                  {reservationActivities.map((item) => (
                    <div key={item.id} className="px-3.5 py-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-medium text-ink">
                          {item.title}
                        </p>
                        <span className="shrink-0 text-[10px] text-muted tabular-nums">
                          {formatDateTime(item.at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-5 text-muted">
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              </DrawerSection>
            ) : null}
          </>
        ) : null}
      </Drawer>

      {selected ? (
        <ReservationStayEditDialog
          key={`${selected.reservation.id}-${editStayOpen ? "open" : "closed"}`}
          open={editStayOpen}
          reservation={selected.reservation}
          rooms={data.rooms}
          roomTypes={data.roomTypes}
          minimumHours={data.settings.minimumHours}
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

      {createBookingOpen ? (
        <ReservationCreateDialog
          open={createBookingOpen}
          defaultPropertyId={selectedPropertyId}
          onClose={() => setCreateBookingOpen(false)}
          onCreated={(reservationId) => setSelectedId(reservationId)}
        />
      ) : null}

      <ConfirmationDialog
        open={confirmCancel}
        onClose={() => {
          if (!cancelling) {
            setConfirmCancel(false);
          }
        }}
        loading={cancelling}
        title="Cancel this reservation?"
        description="The reservation is marked cancelled. Process refunds separately through your payment provider."
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        onConfirm={() => {
          if (!selected || cancelling) {
            return;
          }
          setCancelling(true);
          void cancelReservation(selected.reservation.id)
            .then(async () => {
              await queryClient.invalidateQueries({
                queryKey: ["admin-list", "reservations"],
              });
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
            })
            .finally(() => {
              setCancelling(false);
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
