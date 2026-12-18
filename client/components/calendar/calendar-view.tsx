"use client";

import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/input";
import { PageSkeleton } from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToday } from "@/hooks/use-today";
import { cn } from "@/lib/cn";
import { calendarCells, formatDate, monthLabel } from "@/lib/dates";
import { enrichReservation, findConflicts } from "@/services/selectors";
import type { Reservation } from "@/types/domain";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  DoorOpen,
  LogOut,
  Moon,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type StayKind = "arrival" | "departure" | "in_house";

function stayKind(reservation: Reservation, date: string): StayKind {
  if (reservation.checkIn === date) {
    return "arrival";
  }
  if (reservation.checkOut === date) {
    return "departure";
  }
  return "in_house";
}

const stayTone: Record<StayKind, string> = {
  arrival: "bg-success/12 text-success",
  departure: "bg-warning/15 text-warning",
  in_house: "bg-primary/10 text-primary",
};

const stayIcon: Record<StayKind, React.ReactNode> = {
  arrival: <DoorOpen className="size-3" aria-hidden />,
  departure: <LogOut className="size-3" aria-hidden />,
  in_house: <Moon className="size-3" aria-hidden />,
};

export function CalendarView() {
  const { data, ready } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const todayValue = useToday();
  const [cursor, setCursor] = useState<{ year: number; month: number } | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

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

  if (!ready || !view || !todayValue) {
    return <PageSkeleton contentClassName="h-[520px]" />;
  }

  const reservationsFor = (date: string) => {
    const term = query.trim().toLowerCase();
    return scopedReservations
      .filter(
        (reservation) =>
          reservation.checkIn <= date && date <= reservation.checkOut,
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
      .toSorted((a, b) => a.checkIn.localeCompare(b.checkIn));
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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Operations"
        title="Calendar"
        description="Occupancy at a glance, with arrival and departure markers plus overlap detection."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              setCursor({
                year: Number(todayValue.slice(0, 4)),
                month: Number(todayValue.slice(5, 7)) - 1,
              })
            }
          >
            Today
          </Button>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Previous month"
                onClick={() => moveMonth(-1)}
              >
                <ChevronLeft className="size-4" aria-hidden />
              </Button>
              <h2 className="min-w-40 text-center text-sm font-semibold text-ink">
                {monthLabel(view.year, view.month)}
              </h2>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Next month"
                onClick={() => moveMonth(1)}
              >
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </div>
            <SearchInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter calendar…"
              aria-label="Filter calendar"
              className="w-full sm:w-64"
            />
          </div>

          <div className="overflow-x-auto scrollbar-thin">
            <div className="min-w-165">
              <div className="grid grid-cols-7 border-b border-line bg-canvas/60">
                {weekdays.map((day) => (
                  <div
                    key={day}
                    className="px-2 py-2 text-center text-[10px] font-semibold tracking-wide text-muted uppercase"
                  >
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7">
                {cells.map((cell) => {
                  const reservations = reservationsFor(cell.date);
                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => setSelectedDate(cell.date)}
                      className={cn(
                        "min-h-24 border-b border-r border-line p-1.5 text-left transition-colors hover:bg-canvas/70",
                        !cell.inMonth && "bg-canvas/40",
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex size-6 items-center justify-center rounded-full text-[11px] font-medium",
                          cell.isToday
                            ? "bg-primary text-white"
                            : cell.inMonth
                              ? "text-ink"
                              : "text-muted/60",
                        )}
                      >
                        {Number(cell.date.slice(8))}
                      </span>
                      <div className="mt-1 space-y-0.5">
                        {reservations.slice(0, 2).map((reservation) => {
                          const kind = stayKind(reservation, cell.date);
                          return (
                            <div
                              key={reservation.id}
                              className={cn(
                                "flex items-center gap-1 truncate rounded-sm px-1 py-0.5 text-[10px] font-medium",
                                stayTone[kind],
                              )}
                            >
                              {stayIcon[kind]}
                              <span className="truncate">
                                {reservation.code}
                              </span>
                            </div>
                          );
                        })}
                        {reservations.length > 2 ? (
                          <p className="px-1 text-[10px] text-muted">
                            +{reservations.length - 2} more
                          </p>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Legend</CardTitle>
            </CardHeader>
            <CardBody className="space-y-2.5 text-xs text-muted">
              {[
                { kind: "arrival" as const, label: "Arrival / check-in day" },
                { kind: "in_house" as const, label: "Guest in house" },
                {
                  kind: "departure" as const,
                  label: "Departure / check-out day",
                },
              ].map((item) => (
                <div key={item.kind} className="flex items-center gap-2">
                  <span
                    className={cn(
                      "flex size-5 items-center justify-center rounded-sm",
                      stayTone[item.kind],
                    )}
                  >
                    {stayIcon[item.kind]}
                  </span>
                  {item.label}
                </div>
              ))}
              <p className="pt-1 text-[11px] leading-5">
                Check-out dates are shown as departure markers even though the
                room is available from the property&apos;s check-out time.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Overlap check</CardTitle>
            </CardHeader>
            {conflicts.length ? (
              <div className="divide-y divide-line">
                {conflicts.map((conflict) => {
                  const room = data.rooms.find(
                    (item) => item.id === conflict.roomId,
                  );
                  return (
                    <div
                      key={`${conflict.roomId}-${conflict.first.id}`}
                      className="p-4"
                    >
                      <div className="flex items-start gap-2">
                        <CircleAlert
                          className="mt-0.5 size-4 shrink-0 text-danger"
                          aria-hidden
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink">
                            {room?.name ?? conflict.roomId}
                          </p>
                          <p className="mt-1 text-[11px] leading-5 text-muted">
                            {conflict.first.code} and {conflict.second.code}{" "}
                            overlap from {formatDate(conflict.second.checkIn)}.
                          </p>
                          <Link
                            href={`/reservations?reservation=${conflict.second.id}`}
                            className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                          >
                            Inspect booking{" "}
                            <ArrowRight className="size-3" aria-hidden />
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={<CalendarDays className="size-4" aria-hidden />}
                title="No overlaps detected"
                description="No active reservations share the same room and dates."
              />
            )}
          </Card>
        </div>
      </div>

      <Dialog
        open={Boolean(selectedDate)}
        onClose={() => setSelectedDate(null)}
        title={selectedDate ? formatDate(selectedDate) : "Date"}
        description="Reservations touching the selected date."
        size="lg"
      >
        {selectedEntries.length ? (
          <div className="space-y-2">
            {selectedEntries.map(({ reservation, guest, property, room }) => (
              <Link
                key={reservation.id}
                href={`/reservations?reservation=${reservation.id}`}
                onClick={() => setSelectedDate(null)}
                className="flex items-center justify-between gap-3 rounded-control border border-line p-3 transition-colors hover:bg-canvas/70"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    {guest.fullName} · {reservation.code}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted">
                    {property.name} · {room.name}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <StatusBadge status={reservation.operationalStatus} />
                  <p className="mt-1 text-[10px] text-muted">
                    {stayKind(reservation, selectedDate ?? reservation.checkIn)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Search className="size-4" aria-hidden />}
            title="No reservations on this date"
            description="Try another day or clear the calendar filter."
          />
        )}
      </Dialog>

      <Card>
        <CardHeader>
          <CardTitle>Upcoming movement</CardTitle>
        </CardHeader>
        {(() => {
          const upcoming = scopedReservations
            .filter(
              (reservation) =>
                reservation.checkIn >= todayValue &&
                reservation.checkIn <=
                  new Date(Date.UTC(view.year, view.month + 1, 0))
                    .toISOString()
                    .slice(0, 10),
            )
            .toSorted((a, b) => a.checkIn.localeCompare(b.checkIn))
            .slice(0, 6);

          return upcoming.length ? (
            <Table>
              <Thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Movement</Th>
                  <Th>Guest</Th>
                  <Th>Property</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Open</Th>
                </tr>
              </Thead>
              <Tbody>
                {upcoming.map((reservation) => {
                  const enriched = enrichReservation(data, reservation);
                  return (
                    <Tr key={reservation.id}>
                      <Td className="text-[13px] text-ink">
                        {formatDate(reservation.checkIn)}
                      </Td>
                      <Td>
                        <Badge tone="success">Arrival</Badge>
                      </Td>
                      <Td className="text-[13px] text-ink">
                        {enriched?.guest.fullName ?? "—"}
                      </Td>
                      <Td className="text-[13px] text-muted">
                        {enriched?.property.name ?? "—"} ·{" "}
                        {enriched?.room.name ?? ""}
                      </Td>
                      <Td>
                        <StatusBadge status={reservation.operationalStatus} />
                      </Td>
                      <Td className="text-right">
                        <Link
                          href={`/reservations?reservation=${reservation.id}`}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          View
                        </Link>
                      </Td>
                    </Tr>
                  );
                })}
              </Tbody>
            </Table>
          ) : (
            <EmptyState
              icon={<CalendarDays className="size-4" aria-hidden />}
              title="No upcoming arrivals this month"
              description="Arrivals scheduled for the rest of this month will appear here."
            />
          );
        })()}
      </Card>

      <div className="flex items-center justify-center gap-2 text-[11px] text-muted">
        <ArrowLeft className="size-3" aria-hidden />
        Navigate months with the arrows above. Selection stays local to this
        browser session.
      </div>
    </div>
  );
}
