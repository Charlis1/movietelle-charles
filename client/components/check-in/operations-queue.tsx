"use client";

import { FilterToolbar } from "@/components/admin/filter-toolbar";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/badge";
import { DataEmptyState } from "@/components/ui/empty-state";
import { SearchInput, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { usePagination } from "@/hooks/use-pagination";
import { formatShortDate } from "@/lib/dates";
import { humanize } from "@/lib/format";
import {
  enrichReservation,
  filterReservations,
  registrationProgress,
  stayHours,
} from "@/controllers/app-data-queries";
import { ChevronRight, ClipboardCheck, Search } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";

const ReservationDetailDrawer = dynamic(
  () =>
    import("@/components/check-in/reservation-detail-drawer").then(
      (mod) => mod.ReservationDetailDrawer,
    ),
  { ssr: false },
);

const statusOptions = [
  { value: "all", label: "All statuses" },
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "submitted", label: "Submitted" },
  { value: "under_review", label: "Under review" },
  { value: "ready_for_arrival", label: "Ready for arrival" },
  { value: "checked_in", label: "Checked in" },
  { value: "checked_out", label: "Checked out" },
  { value: "expired", label: "Expired" },
  { value: "cancelled", label: "Cancelled" },
];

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

export function OperationsQueue() {
  const { data } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rows = useMemo(() => {
    const reservations = filterReservations(data, {
      query,
      status,
      propertyId: selectedPropertyId,
    });
    return reservations
      .map((reservation) => enrichReservation(data, reservation))
      .filter((item) => item !== null);
  }, [data, query, status, selectedPropertyId]);

  const pagination = usePagination(rows, {
    resetKey: `${query}|${status}|${selectedPropertyId}`,
  });

  const tabCounts = useMemo(
    () => ({
      all: filterReservations(data, {
        status: "all",
        propertyId: selectedPropertyId,
      }).length,
      needs_attention: filterReservations(data, {
        status: "needs_attention",
        propertyId: selectedPropertyId,
      }).length,
      ready_for_arrival: filterReservations(data, {
        status: "ready_for_arrival",
        propertyId: selectedPropertyId,
      }).length,
      checked_in: filterReservations(data, {
        status: "checked_in",
        propertyId: selectedPropertyId,
      }).length,
    }),
    [data, selectedPropertyId],
  );

  return (
    <>
      <FilterToolbar
        tabListLabel="Check-in queue filters"
        value={status}
        onChange={setStatus}
        tabs={[
          { value: "all", label: "All", count: tabCounts.all },
          {
            value: "needs_attention",
            label: "Needs attention",
            count: tabCounts.needs_attention,
          },
          {
            value: "ready_for_arrival",
            label: "Ready",
            count: tabCounts.ready_for_arrival,
          },
          {
            value: "checked_in",
            label: "In house",
            count: tabCounts.checked_in,
          },
        ]}
      >
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search code, guest, property…"
          aria-label="Search check-in queue"
          className="w-full lg:w-72"
          inputClassName="h-8 pl-8 text-base sm:text-xs"
        />
        <Select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter by status"
          className="h-8 w-full text-xs sm:w-44"
        >
          {statusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </FilterToolbar>

      {rows.length ? (
        <>
          <Table variant="full-bleed" className="min-w-[840px]">
            <Thead>
              <tr>
                <Th>Guest</Th>
                <Th>Reservation</Th>
                <Th>Arrival</Th>
                <Th>Registration</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </Thead>
            <Tbody>
              {pagination.items.map(
                ({ reservation, guest, property, room, registration }) => {
                  const guestName = guest?.fullName?.trim() ?? "";
                  const guestEmail = guest?.email?.trim() ?? "";
                  const propertyRoom = [property?.name, room?.name]
                    .map((value) => value?.trim())
                    .filter((value): value is string => Boolean(value))
                    .join(" · ");
                  const progress = registrationProgress(
                    registration,
                    reservation.registrationStatus,
                  );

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
                            ? formatShortDate(reservation.checkIn)
                            : "—"}
                        </p>
                        <p className="text-[11px] text-muted tabular-nums">
                          {stayHours(reservation)} hours
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <p
                          className={`text-[13px] font-medium ${registrationTextTone(reservation.registrationStatus)}`}
                        >
                          {humanize(reservation.registrationStatus)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                          {progress}% ·{" "}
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
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            pageSize={pagination.pageSize}
            rangeStart={pagination.rangeStart}
            rangeEnd={pagination.rangeEnd}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            label="Check-in queue pagination"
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
            emptyIcon={<ClipboardCheck className="size-4" aria-hidden />}
            emptyTitle="No arrivals in queue"
            emptyDescription="Upcoming and active reservations will appear here."
            filteredIcon={<Search className="size-4" aria-hidden />}
            filteredTitle="No reservations found"
            filteredDescription="Try a different search term, status, or property."
          />
        </div>
      )}
      {selectedId ? (
        <ReservationDetailDrawer
          reservationId={selectedId}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </>
  );
}
