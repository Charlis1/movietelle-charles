"use client";

import { ReservationDetailDrawer } from "@/components/check-in/reservation-detail-drawer";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { useToday } from "@/hooks/use-today";
import { ArrowRight, CalendarDays } from "lucide-react";
import { useState } from "react";

export function ArrivalDeparturePanel() {
  const { data } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const [tab, setTab] = useState("arrivals");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const todayValue = useToday();
  const today = todayValue || "2000-01-01";

  const scoped = data.reservations.filter(
    (reservation) =>
      selectedPropertyId === "all" ||
      reservation.propertyId === selectedPropertyId,
  );
  const active = scoped.filter(
    (reservation) =>
      !["cancelled", "expired"].includes(reservation.operationalStatus),
  );
  const reservations = active.filter((reservation) =>
    tab === "arrivals"
      ? reservation.checkIn === today
      : reservation.checkOut === today,
  );

  if (!todayValue) {
    return <Skeleton className="h-32 rounded-card bg-canvas" />;
  }

  return (
    <>
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          {
            value: "arrivals",
            label: "Arrivals",
            count: active.filter((r) => r.checkIn === today).length,
          },
          {
            value: "departures",
            label: "Departures",
            count: active.filter((r) => r.checkOut === today).length,
          },
        ]}
      />
      <div className="divide-y divide-line">
        {reservations.length ? (
          reservations.map((reservation) => {
            const guest = data.guests.find(
              (item) => item.id === reservation.guestId,
            );
            const room = data.rooms.find(
              (item) => item.id === reservation.roomId,
            );
            if (!guest) {
              return null;
            }
            return (
              <div
                key={reservation.id}
                className="flex items-center gap-3 py-3"
              >
                <Avatar name={guest.fullName} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-ink">
                    {guest.fullName}
                  </p>
                  <p className="truncate text-[11px] text-muted">
                    {room?.name ?? "Room"} · {reservation.code}
                  </p>
                </div>
                <StatusBadge status={reservation.operationalStatus} />
                <button
                  type="button"
                  onClick={() => setSelectedId(reservation.id)}
                  aria-label={`Inspect ${guest.fullName}`}
                  className="rounded-md p-1.5 text-muted transition-colors hover:bg-canvas hover:text-primary"
                >
                  <ArrowRight className="size-3.5" aria-hidden />
                </button>
              </div>
            );
          })
        ) : (
          <EmptyState
            icon={<CalendarDays className="size-4" aria-hidden />}
            title={`No ${tab} today`}
            description="Today's schedule is clear for the selected property."
          />
        )}
      </div>
      <ReservationDetailDrawer
        reservationId={selectedId}
        onClose={() => setSelectedId(null)}
      />
    </>
  );
}
