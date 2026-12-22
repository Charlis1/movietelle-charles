"use client";

import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { DetailRow as DetailLine } from "@/components/ui/detail-list";
import { DataEmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { PageSkeleton } from "@/components/ui/skeleton";
import { StatCard, StatCardGroup } from "@/components/ui/stat-card";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { usePagination } from "@/hooks/use-pagination";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import { formatDate, formatDateTime } from "@/lib/dates";
import {
  enrichReservation,
  filterReservations,
  stayNights,
} from "@/services/selectors";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CircleAlert,
  ClipboardCheck,
  LogOut,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

const statusTabs = [
  { value: "all", label: "All" },
  { value: "due", label: "Due today" },
  { value: "in_house", label: "In house" },
  { value: "completed", label: "Completed" },
];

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
        return reservation.checkOut === today;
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

  if (!ready || !todayValue) {
    return <PageSkeleton />;
  }

  const dueToday = data.reservations.filter(
    (reservation) =>
      reservation.checkOut === todayValue &&
      (selectedPropertyId === "all" ||
        reservation.propertyId === selectedPropertyId),
  ).length;
  const inHouse = data.reservations.filter(
    (reservation) =>
      reservation.operationalStatus === "checked_in" &&
      (selectedPropertyId === "all" ||
        reservation.propertyId === selectedPropertyId),
  ).length;
  const completed = data.reservations.filter(
    (reservation) =>
      reservation.operationalStatus === "checked_out" &&
      (selectedPropertyId === "all" ||
        reservation.propertyId === selectedPropertyId),
  ).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Operations"
        title="Check-out desk"
        description="Track departures, record inventory confirmation, and close out a guest's stay."
        actions={
          <Link
            href="/check-out"
            className={buttonStyles({ size: "sm", className: "text-xs" })}
          >
            Guest check-out portal{" "}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        }
      />

      <StatCardGroup columns={3}>
        <StatCard
          compact
          label="Due today"
          value={dueToday}
          icon={CalendarDays}
          tone="warning"
        />
        <StatCard
          compact
          label="Currently in house"
          value={inHouse}
          icon={LogOut}
          tone="primary"
        />
        <StatCard
          compact
          label="Completed check-outs"
          value={completed}
          icon={Check}
          tone="success"
        />
      </StatCardGroup>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            value={status}
            onChange={setStatus}
            className="w-full lg:min-w-0 lg:flex-1"
            items={statusTabs.map((item) => ({ ...item }))}
          />
          <SearchInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search guest, code, room…"
            aria-label="Search departures"
            className="w-full lg:w-72"
          />
        </div>
        {rows.length ? (
          <>
            <Table>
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
                  ({ reservation, guest, property, room }) => (
                    <Tr key={reservation.id}>
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={guest.fullName} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-ink">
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
                          {formatDate(reservation.checkOut)}
                        </p>
                        <p className="text-[11px] text-muted">
                          {stayNights(reservation)} nights
                        </p>
                      </Td>
                      <Td>
                        <StatusBadge status={reservation.paymentStatus} />
                        <p className="mt-1 text-[11px] text-muted">
                          {reservation.balance > 0
                            ? "Balance outstanding"
                            : "Fully settled"}
                        </p>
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
                          <ArrowRight className="size-3.5" aria-hidden />
                        </Button>
                      </Td>
                    </Tr>
                  ),
                )}
              </Tbody>
            </Table>
            <Pagination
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
        )}
      </Card>

      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={
          selected
            ? `${selected.reservation.code} · ${selected.guest.fullName}`
            : "Departure"
        }
        description={
          selected
            ? `Check-out from ${selected.property.name} · ${selected.room.name}`
            : undefined
        }
        footer={
          selected ? (
            <>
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
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selected.reservation.operationalStatus} />
              <Badge tone={selectedRecord ? "success" : "neutral"}>
                {selectedRecord ? "Inventory confirmed" : "Inventory pending"}
              </Badge>
              <Badge
                tone={
                  selected.reservation.accessReleasedAt ? "success" : "neutral"
                }
              >
                {selected.reservation.accessReleasedAt
                  ? "Access was released"
                  : "Access never released"}
              </Badge>
            </div>

            <section className="rounded-card border border-line bg-canvas/40 p-4">
              <h3 className="mb-1 flex items-center gap-2 text-xs font-semibold text-ink">
                <ClipboardCheck className="size-3.5 text-primary" aria-hidden />
                Departure record
              </h3>
              <DetailLine label="Guest" value={selected.guest.fullName} />
              <DetailLine
                label="Scheduled"
                value={formatDate(selected.reservation.checkOut)}
              />
              <DetailLine
                label="Checked in"
                value={
                  selected.reservation.checkedInAt
                    ? formatDateTime(selected.reservation.checkedInAt)
                    : "Not recorded"
                }
              />
              <DetailLine
                label="Checked out"
                value={
                  selected.reservation.checkedOutAt
                    ? formatDateTime(selected.reservation.checkedOutAt)
                    : "Pending"
                }
              />
              <DetailLine
                label="Recorded by"
                value={selectedRecord?.completedBy ?? "—"}
              />
              <DetailLine label="Notes" value={selectedRecord?.notes ?? "—"} />
            </section>

            {selected.reservation.operationalStatus === "checked_in" ? (
              <div className="flex items-start gap-2.5 rounded-control border border-primary/15 bg-primary/5 p-4">
                <CircleAlert
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden
                />
                <p className="text-xs leading-5 text-ink">
                  Completing check-out records the departure and returns the
                  room to housekeeping. In a live system, server-side rules
                  would also revoke manual access.
                </p>
              </div>
            ) : null}

            <Link
              href={`/check-out/${selected.reservation.token}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonStyles({ size: "sm" })}
            >
              View guest check-out page{" "}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
