"use client";

import { FilterToolbar } from "@/components/admin/filter-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DetailRow as DetailLine } from "@/components/ui/detail-list";
import { DataEmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { WorkspaceTableSkeleton } from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { usePagination } from "@/hooks/use-pagination";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import { formatDate, formatDateTime } from "@/lib/dates";
import { humanize } from "@/lib/format";
import {
  enrichReservation,
  filterReservations,
  stayNights,
} from "@/services/selectors";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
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
    return <WorkspaceTableSkeleton label="Loading check-out desk" />;
  }

  const scopedReservations = filterReservations(data, {
    propertyId: selectedPropertyId,
  });
  const allCount = scopedReservations.filter((reservation) =>
    ["checked_in", "checked_out", "ready_for_arrival"].includes(
      reservation.operationalStatus,
    ),
  ).length;
  const dueToday = scopedReservations.filter(
    (reservation) => reservation.checkOut === todayValue,
  ).length;
  const inHouse = scopedReservations.filter(
    (reservation) => reservation.operationalStatus === "checked_in",
  ).length;
  const completed = scopedReservations.filter(
    (reservation) => reservation.operationalStatus === "checked_out",
  ).length;

  return (
    <div className="flex flex-1 flex-col bg-canvas">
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
            Guest check-out portal{""}
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        }
      />

      <FilterToolbar
        tabListLabel="Check-out queue filters"
        value={status}
        onChange={setStatus}
        tabs={[
          { value: "all", label: "All", count: allCount },
          { value: "due", label: "Due today", count: dueToday },
          { value: "in_house", label: "In house", count: inHouse },
          { value: "completed", label: "Completed", count: completed },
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

      {rows.length ? (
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
                          {reservation.checkOut
                            ? formatDate(reservation.checkOut)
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
              View guest check-out page{""}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
