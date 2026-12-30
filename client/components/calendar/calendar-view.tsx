"use client";

import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { StatusBadge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { useToday } from "@/hooks/use-today";
import { cn } from "@/lib/cn";
import {
  calendarCells,
  datePart,
  formatDate,
  formatShortDate,
  monthLabel,
} from "@/lib/dates";
import {
  enrichReservation,
  findConflicts,
  stayHours,
} from "@/controllers/app-data-queries";
import type { Reservation } from "@/controllers/domain-types";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Search,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type StayKind = "arrival" | "departure" | "in_house";

function stayKind(reservation: Reservation, date: string): StayKind {
  if (datePart(reservation.checkIn) === date) {
    return "arrival";
  }
  if (datePart(reservation.checkOut) === date) {
    return "departure";
  }
  return "in_house";
}

const stayStripTone: Record<StayKind, string> = {
  arrival: "border-l-2 border-success bg-success/10 text-success",
  in_house: "border-l-2 border-muted bg-canvas text-ink",
  departure: "border-l-2 border-warning bg-warning/12 text-warning",
};

const overlapStripTone = "border-l-2 border-danger bg-danger/10 text-danger";

function CalendarSkeleton() {
  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy="true"
      aria-label="Loading calendar"
    >
      <div className="border-b border-line bg-canvas px-6 py-4 sm:px-7">
        <p className="font-mono text-[11px] tracking-[0.06em] text-muted uppercase">
          Schedule
        </p>
        <h1 className="mt-1 font-sans text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl">
          Calendar
        </h1>
      </div>
      <div className="flex items-center justify-between gap-4 border-b border-line bg-surface px-6 py-3 sm:px-7">
        <div className="flex items-center gap-3 text-sm font-medium">
          <Skeleton>January 2026</Skeleton>
          <span className="rounded-control border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-muted">
            Today
          </span>
        </div>
        <div className="h-8 w-64 max-w-full rounded-control border border-line bg-canvas px-3 py-1.5 text-xs text-muted">
          Search guest or room…
        </div>
      </div>
      <div className="grid grid-cols-7 gap-px border-b border-line bg-line">
        {Array.from({ length: 14 }, (_, index) => (
          <div key={index} className="min-h-28 bg-surface p-2">
            <span className="text-xs font-medium tabular-nums">
              <Skeleton>{index + 1}</Skeleton>
            </span>
            {index % 3 === 0 ? (
              <div className="mt-2 truncate px-1.5 py-0.5 text-[11px]">
                <Skeleton className="block w-full">Guest Stay</Skeleton>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CalendarView() {
  const { data, ready } = useAppData();
  const deskHref = useHostDeskHref();
  const { selectedPropertyId } = usePropertyFilter();
  const todayValue = useToday();
  const [cursor, setCursor] = useState<{ year: number; month: number } | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [overlapRibbonOpen, setOverlapRibbonOpen] = useState(true);

  const view = cursor
    ? cursor
    : todayValue
      ? {
          year: Number(todayValue.slice(0, 4)),
          month: Number(todayValue.slice(5, 7)) - 1,
        }
      : null;

  const viewYear = view?.year;
  const viewMonth = view?.month;
  const cells = useMemo(
    () =>
      viewYear !== undefined && viewMonth !== undefined
        ? calendarCells(viewYear, viewMonth)
        : [],
    [viewYear, viewMonth],
  );

  const scopedReservations = useMemo(
    () =>
      data.reservations.filter(
        (reservation) =>
          !["cancelled", "expired"].includes(reservation.operationalStatus) &&
          (selectedPropertyId === "all" ||
            reservation.propertyId === selectedPropertyId),
      ),
    [data.reservations, selectedPropertyId],
  );

  const conflicts = useMemo(
    () =>
      findConflicts(data).filter(
        (conflict) =>
          selectedPropertyId === "all" ||
          conflict.first.propertyId === selectedPropertyId,
      ),
    [data, selectedPropertyId],
  );

  const conflictPairDates = useMemo(() => {
    const map = new Map<string, Array<{ start: string; end: string }>>();
    for (const conflict of conflicts) {
      const overlapStart =
        conflict.first.checkIn > conflict.second.checkIn
          ? conflict.first.checkIn
          : conflict.second.checkIn;
      const overlapEnd =
        conflict.first.checkOut < conflict.second.checkOut
          ? conflict.first.checkOut
          : conflict.second.checkOut;
      if (overlapStart >= overlapEnd) {
        continue;
      }
      for (const id of [conflict.first.id, conflict.second.id]) {
        const list = map.get(id) ?? [];
        list.push({ start: overlapStart, end: overlapEnd });
        map.set(id, list);
      }
    }
    return map;
  }, [conflicts]);

  if (!ready || !view || !todayValue) {
    return <CalendarSkeleton />;
  }

  const isOverlappingOnDate = (reservationId: string, date: string) => {
    const ranges = conflictPairDates.get(reservationId);
    if (!ranges) {
      return false;
    }
    return ranges.some((range) => {
      const startDay = datePart(range.start);
      const endDay = datePart(range.end);
      return startDay === endDay
        ? date === startDay
        : date >= startDay && date < endDay;
    });
  };

  const reservationsFor = (date: string) => {
    const term = query.trim().toLowerCase();
    return scopedReservations
      .filter(
        (reservation) =>
          datePart(reservation.checkIn) <= date &&
          date <= datePart(reservation.checkOut),
      )
      .filter((reservation) => {
        if (!term) {
          return true;
        }
        const enriched = enrichReservation(data, reservation);
        return [
          reservation.code,
          enriched?.guest.fullName ?? "",
          enriched?.property.name ?? "",
          enriched?.room.name ?? "",
        ].some((value) => value.toLowerCase().includes(term));
      })
      .toSorted((a, b) => {
        const aOverlap = isOverlappingOnDate(a.id, date) ? 0 : 1;
        const bOverlap = isOverlappingOnDate(b.id, date) ? 0 : 1;
        if (aOverlap !== bOverlap) {
          return aOverlap - bOverlap;
        }
        return a.checkIn.localeCompare(b.checkIn);
      });
  };

  const selectedEntries = selectedDate
    ? reservationsFor(selectedDate)
        .map((reservation) => enrichReservation(data, reservation))
        .filter((item) => item !== null)
    : [];

  const moveMonth = (delta: number) => {
    const next = new Date(Date.UTC(view.year, view.month + delta, 1));
    setCursor({
      year: next.getUTCFullYear(),
      month: next.getUTCMonth(),
    });
  };

  const jumpToDate = (isoDate: string) => {
    const day = datePart(isoDate);
    setCursor({
      year: Number(day.slice(0, 4)),
      month: Number(day.slice(5, 7)) - 1,
    });
    setSelectedDate(day);
  };

  const monthEnd = new Date(Date.UTC(view.year, view.month + 1, 0))
    .toISOString()
    .slice(0, 10);
  const upcoming = scopedReservations
    .filter((reservation) => {
      const checkInDay = datePart(reservation.checkIn);
      return checkInDay >= todayValue && checkInDay <= monthEnd;
    })
    .toSorted((a, b) => a.checkIn.localeCompare(b.checkIn))
    .slice(0, 6);

  return (
    <div className="flex flex-1 flex-col bg-canvas">
      <PageHeader
        variant="full-bleed"
        eyebrow="Operations"
        title="Calendar"
        actions={
          conflicts.length > 0 ? (
            <button
              type="button"
              aria-expanded={overlapRibbonOpen}
              aria-controls="overlap-ribbon"
              onClick={() => setOverlapRibbonOpen((open) => !open)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border border-danger/30 bg-danger/10 px-3 text-xs font-medium whitespace-nowrap text-danger transition-colors hover:bg-danger/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
            >
              <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
              <span className="tabular-nums">
                {conflicts.length}{" "}
                {conflicts.length === 1 ? "overlap" : "overlaps"} ·{" "}
                {overlapRibbonOpen ? "Hide" : "Show"}
              </span>
              {overlapRibbonOpen ? (
                <ChevronUp className="size-3.5 shrink-0" aria-hidden />
              ) : (
                <ChevronDown className="size-3.5 shrink-0" aria-hidden />
              )}
            </button>
          ) : undefined
        }
      />

      {conflicts.length > 0 && overlapRibbonOpen ? (
        <section
          id="overlap-ribbon"
          aria-label="Detected booking overlaps"
          className="border-b border-line border-l-2 border-l-danger bg-danger/8"
        >
          <div className="divide-y divide-danger/20">
            {conflicts.map((conflict) => {
              const room = data.rooms.find(
                (item) => item.id === conflict.roomId,
              );
              const property = data.properties.find(
                (item) => item.id === conflict.first.propertyId,
              );
              const overlapStart =
                conflict.first.checkIn > conflict.second.checkIn
                  ? conflict.first.checkIn
                  : conflict.second.checkIn;
              const roomProperty = [room?.name, property?.name]
                .map((value) => value?.trim())
                .filter(Boolean)
                .join(" · ");

              return (
                <div
                  key={`${conflict.roomId}-${conflict.first.id}-${conflict.second.id}`}
                  className="grid grid-cols-1 items-center gap-2 px-6 py-2.5 sm:px-7 md:grid-cols-12 md:gap-4"
                >
                  <span
                    title={roomProperty || undefined}
                    className="truncate text-[13px] font-medium text-ink md:col-span-4"
                  >
                    {roomProperty || conflict.roomId}
                  </span>
                  <span className="text-xs whitespace-nowrap text-muted tabular-nums md:col-span-3">
                    From {formatShortDate(overlapStart)}
                  </span>
                  <Link
                    href={deskHref(
                      `/reservations?reservation=${conflict.second.id}`,
                    )}
                    className="font-mono text-xs font-medium whitespace-nowrap text-danger tabular-nums hover:underline md:col-span-4"
                  >
                    {conflict.first.code} × {conflict.second.code}
                  </Link>
                  <div className="md:col-span-1 md:text-right">
                    <button
                      type="button"
                      onClick={() => jumpToDate(overlapStart)}
                      className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-medium whitespace-nowrap text-muted transition-colors hover:text-ink"
                    >
                      Jump
                      <ChevronRight className="size-3.5" aria-hidden />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section
        aria-label="Calendar navigation, legend, and filter"
        className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-6 py-2.5 sm:px-7"
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => moveMonth(-1)}
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-control border border-line bg-surface text-ink transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <h2 className="min-w-36 px-2 text-center font-heading text-lg font-normal whitespace-nowrap text-ink tabular-nums">
            {monthLabel(view.year, view.month)}
          </h2>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => moveMonth(1)}
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-control border border-line bg-surface text-ink transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() =>
              setCursor({
                year: Number(todayValue.slice(0, 4)),
                month: Number(todayValue.slice(5, 7)) - 1,
              })
            }
            className="ml-1 inline-flex h-8 cursor-pointer items-center rounded-control border border-line bg-surface px-3 text-xs font-medium whitespace-nowrap text-ink transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
          >
            Today
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="inline-block h-3 w-3.5 shrink-0 rounded-control border-l-2 border-success bg-success/12"
              aria-hidden
            />
            Arrival
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="inline-block h-3 w-3.5 shrink-0 rounded-control border-l-2 border-muted bg-canvas"
              aria-hidden
            />
            In house
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="inline-block h-3 w-3.5 shrink-0 rounded-control border-l-2 border-warning bg-warning/15"
              aria-hidden
            />
            Departure
          </span>
          {conflicts.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-danger">
              <span
                className="inline-block h-3 w-3.5 shrink-0 rounded-control border-l-2 border-danger bg-danger/12"
                aria-hidden
              />
              Overlap
            </span>
          ) : null}
        </div>

        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter calendar…"
          aria-label="Filter calendar"
          className="w-full lg:w-64"
          inputClassName="h-8 pl-8 text-base sm:text-xs"
        />
      </section>

      <section
        aria-label="Month schedule grid"
        className="overflow-x-auto border-b border-line bg-surface scrollbar-thin"
      >
        <div className="min-w-[780px]">
          <div className="grid grid-cols-7 border-b border-line bg-canvas/80">
            {weekdays.map((day) => (
              <div
                key={day}
                className="px-3 py-2 font-brand text-[10px] font-semibold tracking-[0.12em] text-muted uppercase"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-px bg-line">
            {cells.map((cell) => {
              const reservations = reservationsFor(cell.date);
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => setSelectedDate(cell.date)}
                  className={cn(
                    "flex min-h-28 cursor-pointer flex-col p-2 text-left transition-colors hover:bg-canvas/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-secondary/45",
                    cell.inMonth ? "bg-surface" : "bg-canvas/50",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-control text-xs font-medium tabular-nums",
                      cell.isToday
                        ? "bg-primary text-white"
                        : cell.inMonth
                          ? "text-ink"
                          : "text-muted/60",
                    )}
                  >
                    {Number(cell.date.slice(8))}
                  </span>
                  <div className="mt-1.5 flex w-full flex-col gap-1">
                    {reservations.slice(0, 3).map((reservation) => {
                      const kind = stayKind(reservation, cell.date);
                      const isOverlap = isOverlappingOnDate(
                        reservation.id,
                        cell.date,
                      );
                      return (
                        <div
                          key={reservation.id}
                          className={cn(
                            "truncate rounded-control px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums",
                            isOverlap ? overlapStripTone : stayStripTone[kind],
                          )}
                        >
                          {reservation.code}
                        </div>
                      );
                    })}
                    {reservations.length > 3 ? (
                      <p className="px-1 text-[10px] font-medium text-muted tabular-nums">
                        +{reservations.length - 3} more
                      </p>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="upcoming-movement-heading"
        className="mt-6 border-y border-line bg-surface"
      >
        <div className="border-b border-line px-6 py-3.5 sm:px-7">
          <h2
            id="upcoming-movement-heading"
            className="font-heading text-lg font-normal text-ink"
          >
            Upcoming movement
          </h2>
        </div>
        {upcoming.length ? (
          <Table variant="full-bleed" className="min-w-[820px]">
            <Thead>
              <tr>
                <Th>Date</Th>
                <Th>Movement</Th>
                <Th>Guest</Th>
                <Th>Property</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </Thead>
            <Tbody>
              {upcoming.map((reservation) => {
                const enriched = enrichReservation(data, reservation);
                const guestName = enriched?.guest.fullName?.trim() ?? "";
                const propertyRoom = [
                  enriched?.property.name,
                  enriched?.room.name,
                ]
                  .map((value) => value?.trim())
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <Tr key={reservation.id}>
                    <Td className="whitespace-nowrap text-[13px] text-ink tabular-nums">
                      {formatDate(reservation.checkIn)}
                    </Td>
                    <Td className="whitespace-nowrap text-[13px] font-medium text-success">
                      Arrival
                    </Td>
                    <Td>
                      <p
                        title={guestName || undefined}
                        className="max-w-[240px] truncate text-[13px] font-medium text-ink"
                      >
                        {guestName || "—"}
                      </p>
                    </Td>
                    <Td>
                      <p
                        title={propertyRoom || undefined}
                        className="max-w-[280px] truncate text-[13px] text-muted"
                      >
                        {propertyRoom || "—"}
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <StatusBadge
                        status={reservation.operationalStatus}
                        variant="flat"
                      />
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      <Link
                        href={deskHref(
                          `/reservations?reservation=${reservation.id}`,
                        )}
                        className="inline-flex items-center gap-0.5 text-xs font-medium text-muted transition-colors hover:text-ink"
                      >
                        Inspect
                        <ChevronRight className="size-3.5" aria-hidden />
                      </Link>
                    </Td>
                  </Tr>
                );
              })}
            </Tbody>
          </Table>
        ) : (
          <div className="px-6 py-8 sm:px-7">
            <EmptyState
              icon={<CalendarDays className="size-4" aria-hidden />}
              title="No upcoming arrivals this month"
              description="Arrivals scheduled for the rest of this month will appear here."
            />
          </div>
        )}
      </section>

      <Dialog
        open={Boolean(selectedDate)}
        onClose={() => setSelectedDate(null)}
        title={selectedDate ? formatDate(selectedDate) : "Date"}
        titleClassName="font-heading text-xl font-normal"
        description="Reservations touching the selected date."
        size="lg"
        bodyClassName={
          selectedEntries.length ? "overflow-y-auto p-0" : undefined
        }
      >
        {selectedEntries.length ? (
          <div className="divide-y divide-line">
            {selectedEntries.map(({ reservation, guest, property, room }) => {
              const propertyRoom = [property?.name, room?.name]
                .map((value) => value?.trim())
                .filter(Boolean)
                .join(" · ");
              const isOverlap = selectedDate
                ? isOverlappingOnDate(reservation.id, selectedDate)
                : false;

              return (
                <Link
                  key={reservation.id}
                  href={deskHref(`/reservations?reservation=${reservation.id}`)}
                  onClick={() => setSelectedDate(null)}
                  className={cn(
                    "flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-canvas/70",
                    isOverlap ? "bg-danger/5" : "bg-surface",
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-ink">
                      {guest.fullName}{" "}
                      <span className="font-mono text-xs text-muted tabular-nums">
                        · {reservation.code}
                      </span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted tabular-nums">
                      {propertyRoom || "—"} · {stayHours(reservation)} hours
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <StatusBadge
                      status={reservation.operationalStatus}
                      variant="flat"
                    />
                    <p className="mt-1 text-[10px] text-muted">
                      {isOverlap
                        ? "Overlap"
                        : stayKind(
                            reservation,
                            selectedDate ?? reservation.checkIn,
                          ).replaceAll("_", " ")}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Search className="size-4" aria-hidden />}
            title="No reservations on this date"
            description="Try another day or clear the calendar filter."
          />
        )}
      </Dialog>
    </div>
  );
}
