"use client";

import { ReservationDetailDrawer } from "@/components/check-in/reservation-detail-drawer";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataEmptyState } from "@/components/ui/empty-state";
import { SearchInput, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Progress } from "@/components/ui/progress";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { usePagination } from "@/hooks/use-pagination";
import { formatShortDate } from "@/lib/dates";
import {
  enrichReservation,
  filterReservations,
  registrationProgress,
  stayNights,
} from "@/services/selectors";
import { ChevronRight, ClipboardCheck, Search } from "lucide-react";
import { useMemo, useState } from "react";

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

export function OperationsQueue({
  compact = false,
  initialStatus = "all",
}: {
  compact?: boolean;
  initialStatus?: string;
}) {
  const { data } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rows = useMemo(() => {
    const reservations = filterReservations(data, {
      query,
      status,
      propertyId: selectedPropertyId,
    });
    return reservations
      .map((reservation) => enrichReservation(data, reservation))
      .filter((item) => item !== null)
      .slice(0, compact ? 6 : undefined);
  }, [data, query, status, selectedPropertyId, compact]);

  const pagination = usePagination(rows, {
    resetKey: `${query}|${status}|${selectedPropertyId}|${compact}`,
  });

  const needsAttention = useMemo(
    () =>
      filterReservations(data, {
        status: "needs_attention",
        propertyId: selectedPropertyId,
      }).length,
    [data, selectedPropertyId],
  );

  return (
    <>
      {!compact ? (
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            value={status}
            onChange={setStatus}
            className="w-full sm:min-w-0 sm:flex-1"
            items={[
              { value: "all", label: "All" },
              {
                value: "needs_attention",
                label: "Needs attention",
                count: needsAttention,
              },
              { value: "ready_for_arrival", label: "Ready" },
              { value: "checked_in", label: "In house" },
            ]}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search code, guest, property…"
              aria-label="Search check-in queue"
              className="w-full sm:w-64"
            />
            <Select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              aria-label="Filter by status"
              className="sm:w-44"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
      ) : null}

      {rows.length ? (
        <Table>
          <Thead>
            <tr>
              <Th>Guest</Th>
              <Th>Reservation</Th>
              <Th>Arrival</Th>
              <Th className="w-40">Registration</Th>
              <Th>Status</Th>
              <Th className="text-right">Action</Th>
            </tr>
          </Thead>
          <Tbody>
            {pagination.items.map(
              ({ reservation, guest, property, room, registration }) => (
                <Tr key={reservation.id}>
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={guest.fullName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">
                          {guest.fullName}
                        </p>
                        <p className="truncate text-[11px] text-muted">
                          {guest.email}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <p className="font-mono text-xs text-ink">
                      {reservation.code}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {property.name} · {room.name}
                    </p>
                  </Td>
                  <Td>
                    <p className="text-[13px] text-ink">
                      {formatShortDate(reservation.checkIn)}
                    </p>
                    <p className="text-[11px] text-muted">
                      {stayNights(reservation)} nights
                    </p>
                  </Td>
                  <Td>
                    <Progress
                      value={registrationProgress(
                        registration,
                        reservation.registrationStatus,
                      )}
                      label="Registration"
                    />
                  </Td>
                  <Td>
                    <StatusBadge status={reservation.operationalStatus} />
                  </Td>
                  <Td className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedId(reservation.id)}
                    >
                      Inspect
                      <ChevronRight className="size-3.5" aria-hidden />
                    </Button>
                  </Td>
                </Tr>
              ),
            )}
          </Tbody>
        </Table>
      ) : (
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
      )}
      {!compact && rows.length ? (
        <Pagination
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
      ) : null}
      <ReservationDetailDrawer
        reservationId={selectedId}
        onClose={() => setSelectedId(null)}
      />
      {compact ? (
        <div className="border-t border-line px-4 py-3 text-center">
          <ClipboardCheck
            className="mr-1.5 inline size-3.5 text-muted"
            aria-hidden
          />
          <span className="text-xs text-muted">
            Open the check-in page for the full operations queue.
          </span>
        </div>
      ) : null}
    </>
  );
}
