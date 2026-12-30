"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { useToday } from "@/hooks/use-today";
import { cn } from "@/lib/cn";
import { datePart } from "@/lib/dates";
import { CalendarDays, ChevronRight } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

const ReservationDetailDrawer = dynamic(
  () =>
    import("@/components/check-in/reservation-detail-drawer").then(
      (mod) => mod.ReservationDetailDrawer,
    ),
  { ssr: false },
);

function format24HourClock(value: string): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) {
    return value;
  }
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

export function ArrivalDeparturePanel() {
  const { data, ready } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const [tab, setTab] = useState<"arrivals" | "departures">("departures");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const todayValue = useToday();
  const today = todayValue || "2000-01-01";
  const isLoading = !ready || !todayValue;

  const scoped = data.reservations.filter(
    (reservation) =>
      selectedPropertyId === "all" ||
      reservation.propertyId === selectedPropertyId,
  );
  const active = scoped.filter(
    (reservation) =>
      !["cancelled", "expired"].includes(reservation.operationalStatus),
  );
  const arrivalsList = active.filter(
    (reservation) => datePart(reservation.checkIn) === today,
  );
  const departuresList = active.filter(
    (reservation) => datePart(reservation.checkOut) === today,
  );
  const reservations = tab === "arrivals" ? arrivalsList : departuresList;

  return (
    <section
      aria-labelledby="arrivals-departures-heading"
      aria-busy={isLoading || undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-mt-bg-alt/60 px-6 py-3.5 sm:px-7">
        <h2
          id="arrivals-departures-heading"
          className="font-heading text-lg font-normal text-ink"
        >
          Arrivals &amp; departures
        </h2>
        <div
          role="tablist"
          aria-label="Toggle arrivals or departures"
          className="inline-flex rounded-control border border-line bg-canvas p-0.5"
        >
          {(
            [
              {
                value: "arrivals",
                label: "Arrivals",
                count: arrivalsList.length,
              },
              {
                value: "departures",
                label: "Departures",
                count: departuresList.length,
              },
            ] as const
          ).map((item) => {
            const activeTab = tab === item.value;
            return (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={activeTab}
                onClick={() => setTab(item.value)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-control px-2.5 py-1 text-xs transition-colors tabular-nums",
                  activeTab
                    ? "bg-surface font-medium text-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                <span>{item.label}</span>
                <Skeleton loading={isLoading} className="font-mono text-[11px]">
                  {isLoading ? 0 : item.count}
                </Skeleton>
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <div className="divide-y divide-line bg-surface px-6 py-4 sm:px-7">
          {[0, 1].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
            >
              <div className="space-y-1">
                <p className="text-sm font-medium leading-snug">
                  <Skeleton>Guest Reservation Name</Skeleton>
                </p>
                <p className="text-xs leading-snug">
                  <Skeleton>Deluxe Suite · Check-in 14:00</Skeleton>
                </p>
              </div>
              <span className="text-xs font-medium">
                <Skeleton>Confirmed</Skeleton>
              </span>
            </div>
          ))}
        </div>
      ) : reservations.length > 0 ? (
        <ul className="divide-y divide-line bg-surface">
          {reservations.map((reservation) => {
            const guest = data.guests.find(
              (item) => item.id === reservation.guestId,
            );
            const room = data.rooms.find(
              (item) => item.id === reservation.roomId,
            );
            const property = data.properties.find(
              (item) => item.id === reservation.propertyId,
            );
            if (!guest) {
              return null;
            }
            const guestCount = reservation.adults + reservation.children;
            const clock = property
              ? format24HourClock(
                  tab === "arrivals"
                    ? property.checkInTime
                    : property.checkOutTime,
                )
              : "—";

            return (
              <li key={reservation.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(reservation.id)}
                  className="group flex w-full cursor-pointer items-center justify-between gap-4 bg-surface px-6 py-3.5 text-left transition-colors hover:bg-mt-bg-alt/60 focus-visible:bg-mt-bg-alt/60 sm:px-7"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {guest.fullName}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {room?.name ?? "Room"} · {guestCount}{" "}
                      {guestCount === 1 ? "guest" : "guests"}
                    </p>
                  </div>
                  <div className="relative flex shrink-0 items-center">
                    <span className="font-mono text-xs tabular-nums text-ink transition-transform group-hover:-translate-x-5 group-focus-visible:-translate-x-5">
                      {clock}
                    </span>
                    <ChevronRight
                      className="pointer-events-none absolute right-0 size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                      aria-hidden
                    />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center justify-center bg-surface px-6 py-9 text-center">
          <span className="flex size-8 items-center justify-center rounded-control border border-line bg-canvas text-muted">
            <CalendarDays className="size-4" aria-hidden />
          </span>
          <p className="mt-2.5 text-sm font-medium text-ink">
            No {tab} scheduled today
          </p>
          <p className="mt-1 text-xs text-muted">
            Today&apos;s {tab} list is clear for the current selection.
          </p>
        </div>
      )}

      {selectedId ? (
        <ReservationDetailDrawer
          reservationId={selectedId}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </section>
  );
}
