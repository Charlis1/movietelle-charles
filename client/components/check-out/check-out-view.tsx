"use client";

import { FilterToolbar } from "@/components/admin/filter-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Drawer, DrawerLedgerRow, DrawerSection } from "@/components/ui/drawer";
import { DataEmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { TableRowsSkeleton } from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { usePagination } from "@/hooks/use-pagination";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import { datePart, formatDate, formatDateTime } from "@/lib/dates";
import { formatCurrency, humanize } from "@/lib/format";
import {
  enrichReservation,
  filterReservations,
  stayHours,
} from "@/controllers/app-data-queries";
import {
  ArrowUpRight,
  ChevronRight,
  CircleCheck,
  LogOut,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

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

export function CheckOutView() {
  const { data, ready, completeCheckout } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const todayValue = useToday();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const checkoutInFlightRef = useRef(false);

  const rows = useMemo(() => {
    const matches = filterReservations(data, {
      query,
      propertyId: selectedPropertyId,
    });
    const today = todayValue;
    const filtered = matches.filter((reservation) => {
      if (status === "due") {
        return datePart(reservation.checkOut) === today;
      }
      if (status === "in_house") {
        return reservation.operationalStatus === "checked_in";
      }
      if (status === "completed") {
        return reservation.operationalStatus === "checked_out";
      }
      return ["checked_in", "checked_out", "ready_for_arrival"].includes(
        reservation.operationalStatus,
      );
    });
    return filtered
      .map((reservation) => enrichReservation(data, reservation))
      .filter((item) => item !== null)
      .toSorted((a, b) =>
        a.reservation.checkOut.localeCompare(b.reservation.checkOut),
      );
  }, [data, query, selectedPropertyId, status, todayValue]);

  const pagination = usePagination(rows, {
    resetKey: `${query}|${status}|${selectedPropertyId}|${todayValue}`,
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
  const selectedRecord = selected
    ? data.checkOuts.find(
        (record) => record.reservationId === selected.reservation.id,
      )
    : undefined;

  const isLoading = !ready || !todayValue;

  const scopedReservations = filterReservations(data, {
    propertyId: selectedPropertyId,
  });
  const allCount = scopedReservations.filter((reservation) =>
    ["checked_in", "checked_out", "ready_for_arrival"].includes(
      reservation.operationalStatus,
    ),
  ).length;
  const dueToday = scopedReservations.filter(
    (reservation) => datePart(reservation.checkOut) === todayValue,
  ).length;
  const inHouse = scopedReservations.filter(
    (reservation) => reservation.operationalStatus === "checked_in",
  ).length;
  const completed = scopedReservations.filter(
    (reservation) => reservation.operationalStatus === "checked_out",
  ).length;

  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy={isLoading || undefined}
      aria-label={isLoading ? "Loading check-out desk" : undefined}
    >
      <PageHeader
        variant="full-bleed"
        eyebrow="Operations"
        title="Check-out desk"
        actions={
          <Link
            href="/check-out"
            className={buttonStyles({
              variant: "outline",
              size: "sm",
              className: "text-xs",
            })}
          >
            Guest check-out portal{" "}
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        }
      />

      <FilterToolbar
        tabListLabel="Check-out queue filters"
        value={status}
        onChange={setStatus}
        tabs={[
          {
            value: "all",
            label: "All",
            count: isLoading ? undefined : allCount,
          },
          {
            value: "due",
            label: "Due today",
            count: isLoading ? undefined : dueToday,
          },
          {
            value: "in_house",
            label: "In house",
            count: isLoading ? undefined : inHouse,
          },
          {
            value: "completed",
            label: "Completed",
            count: isLoading ? undefined : completed,
          },
        ]}
      >
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search guest, code, room…"
          aria-label="Search departures"
          className="w-full lg:w-72"
          inputClassName="h-8 pl-8 text-base sm:text-xs"
        />
      </FilterToolbar>

      {isLoading ? (
        <TableRowsSkeleton />
      ) : rows.length ? (
        <>
          <Table variant="full-bleed" className="min-w-[840px]">
            <Thead>
              <tr>
                <Th>Guest</Th>
                <Th>Reservation</Th>
                <Th>Departure</Th>
                <Th>Payment</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </Thead>
            <Tbody>
              {pagination.items.map(
                ({ reservation, guest, property, room }) => {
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
                          {reservation.checkOut
                            ? formatDate(reservation.checkOut)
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
                        <p className="mt-0.5 text-[11px] text-muted">
                          {hasBalance
                            ? reservation.balance > 0
                              ? "Balance outstanding"
                              : "Fully settled"
                            : "—"}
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
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            pageSize={pagination.pageSize}
            rangeStart={pagination.rangeStart}
            rangeEnd={pagination.rangeEnd}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            label="Departure pagination"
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
            emptyIcon={<LogOut className="size-4" aria-hidden />}
            emptyTitle="No departures yet"
            emptyDescription="Checked-in and upcoming departures will appear here."
            filteredIcon={<Search className="size-4" aria-hidden />}
            filteredTitle="No departures found"
            filteredDescription="Try another status tab, property, or search term."
          />
        </div>
      )}

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? selected.guest.fullName : "Departure"}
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
              <Link
                href={`/check-out/${selected.reservation.token}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-ink"
              >
                Guest check-out page
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
              {selected.reservation.operationalStatus === "checked_in" ? (
                <Button
                  variant="primary"
                  size="sm"
                  loading={checkingOut}
                  disabled={checkingOut}
                  onClick={() => {
                    if (checkoutInFlightRef.current) {
                      return;
                    }
                    checkoutInFlightRef.current = true;
                    setCheckingOut(true);
                    void completeCheckout(selected.reservation.id)
                      .then(() => {
                        toast.success("Check-out completed", {
                          description: `${selected.guest.fullName}'s departure is recorded.`,
                        });
                      })
                      .catch((error) => {
                        toast.error("Could not complete check-out", {
                          description: userFacingError(
                            error,
                            "Try again shortly.",
                          ),
                        });
                      })
                      .finally(() => {
                        checkoutInFlightRef.current = false;
                        setCheckingOut(false);
                      });
                  }}
                >
                  Complete check-out
                  <LogOut className="size-3.5" aria-hidden />
                </Button>
              ) : null}
            </>
          ) : null
        }
      >
        {selected ? (
          <>
            {selected.reservation.operationalStatus === "checked_out" ? (
              <DrawerSection first>
                <div className="flex items-center gap-2 rounded-control bg-success/8 px-3 py-2.5 text-xs font-medium text-success">
                  <CircleCheck className="size-4 shrink-0" aria-hidden />
                  <span>
                    Checked out{" "}
                    {selected.reservation.checkedOutAt
                      ? formatDateTime(selected.reservation.checkedOutAt)
                      : "recorded"}
                  </span>
                </div>
              </DrawerSection>
            ) : selected.reservation.operationalStatus === "checked_in" &&
              selected.reservation.balance > 0 ? (
              <DrawerSection first>
                <Alert tone="warning" className="text-xs leading-5">
                  Outstanding balance of{" "}
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(selected.reservation.balance)}
                  </span>{" "}
                  remains on this stay. Confirm settlement before closing out.
                </Alert>
              </DrawerSection>
            ) : selected.reservation.operationalStatus !== "checked_in" ? (
              <DrawerSection first>
                <Alert tone="info" className="text-xs leading-5">
                  Guest has not been checked in yet. Check-out becomes available
                  once arrival is confirmed.
                </Alert>
              </DrawerSection>
            ) : null}

            <DrawerSection
              title="Departure record"
              first={
                selected.reservation.operationalStatus === "checked_in" &&
                selected.reservation.balance === 0
              }
            >
              <div className="divide-y divide-line/70">
                <DrawerLedgerRow
                  label="Scheduled"
                  value={formatDate(selected.reservation.checkOut)}
                />
                <DrawerLedgerRow
                  label="Stay"
                  value={`${stayHours(selected.reservation)} hours · ${selected.room.name}`}
                />
                <DrawerLedgerRow
                  label="Balance"
                  emphasize={selected.reservation.balance > 0}
                  value={
                    <span className="tabular-nums">
                      {formatCurrency(selected.reservation.balance)} ·{" "}
                      {selected.reservation.paymentStatus === "paid"
                        ? "Paid"
                        : humanize(selected.reservation.paymentStatus)}
                    </span>
                  }
                />
                <DrawerLedgerRow
                  label="Checked in"
                  value={
                    selected.reservation.checkedInAt
                      ? formatDateTime(selected.reservation.checkedInAt)
                      : "Not recorded"
                  }
                />
                <DrawerLedgerRow
                  label="Checked out"
                  value={
                    selected.reservation.checkedOutAt
                      ? formatDateTime(selected.reservation.checkedOutAt)
                      : "Pending"
                  }
                />
                <DrawerLedgerRow
                  label="Access"
                  value={
                    selected.reservation.accessReleasedAt
                      ? "Released"
                      : "Not released"
                  }
                />
                <DrawerLedgerRow
                  label="Inventory"
                  value={selectedRecord ? "Confirmed" : "Pending"}
                />
                {selectedRecord?.completedBy ? (
                  <DrawerLedgerRow
                    label="Recorded by"
                    value={selectedRecord.completedBy}
                  />
                ) : null}
              </div>
              {selectedRecord?.notes ? (
                <p className="mt-3 rounded-control border border-line bg-canvas/40 px-3 py-2 text-xs leading-5 text-muted">
                  <span className="font-medium text-ink">Departure note:</span>{" "}
                  {selectedRecord.notes}
                </p>
              ) : null}
            </DrawerSection>

            {selected.reservation.operationalStatus === "checked_in" ? (
              <DrawerSection title="Housekeeping impact">
                <p className="text-xs leading-5 text-muted">
                  Completing check-out records the departure and returns{" "}
                  <span className="font-medium text-ink">
                    {selected.room.name}
                  </span>{" "}
                  to housekeeping.
                </p>
              </DrawerSection>
            ) : null}
          </>
        ) : null}
      </Drawer>
    </div>
  );
}
