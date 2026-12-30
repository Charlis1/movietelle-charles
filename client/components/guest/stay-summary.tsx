import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  formatDate,
  formatTimeLabel,
  hoursBetween,
  normalizeStayTimestamp,
} from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import type { Property, Reservation, Room } from "@/controllers/domain-types";
import { CalendarDays, MapPin, UserRound } from "lucide-react";

export function StaySummary({
  reservation,
  property,
  room,
  guestName,
  compact = false,
}: {
  reservation: Reservation;
  property: Property;
  room: Room;
  guestName: string;
  compact?: boolean;
}) {
  return (
    <Card className={compact ? "p-5" : "p-5 sm:p-6"}>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={reservation.operationalStatus} />
        <Badge tone="primary">
          Registration: {reservation.registrationStatus.replaceAll("_", " ")}
        </Badge>
        <span className="ml-auto font-mono text-[11px] text-muted">
          {reservation.code}
        </span>
      </div>

      <h2 className="mt-4 text-base font-semibold tracking-[-0.01em] text-ink">
        {property.name}
      </h2>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
        <MapPin className="size-3.5" aria-hidden />
        {[property.address, property.city, property.province]
          .filter(Boolean)
          .filter(
            (part, idx, arr) =>
              idx === 0 ||
              !arr[0].toLowerCase().includes(part.trim().toLowerCase()),
          )
          .join(", ")}
      </p>

      <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
        <div className="flex items-start gap-2.5">
          <CalendarDays
            className="mt-0.5 size-4 shrink-0 text-primary"
            aria-hidden
          />
          <div>
            <p className="text-[11px] text-muted">Check-in</p>
            <p className="text-[13px] font-medium text-ink">
              {formatDate(reservation.checkIn)}
            </p>
            <p className="text-[11px] text-muted">
              From{" "}
              {formatTimeLabel(
                normalizeStayTimestamp(reservation.checkIn).slice(11, 16),
              )}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <CalendarDays
            className="mt-0.5 size-4 shrink-0 text-primary"
            aria-hidden
          />
          <div>
            <p className="text-[11px] text-muted">Check-out</p>
            <p className="text-[13px] font-medium text-ink">
              {formatDate(reservation.checkOut)}
            </p>
            <p className="text-[11px] text-muted">
              By{" "}
              {formatTimeLabel(
                normalizeStayTimestamp(reservation.checkOut).slice(11, 16),
              )}{" "}
              · {hoursBetween(reservation.checkIn, reservation.checkOut)} hours
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <UserRound
            className="mt-0.5 size-4 shrink-0 text-primary"
            aria-hidden
          />
          <div>
            <p className="text-[11px] text-muted">Your room</p>
            <p className="text-[13px] font-medium text-ink">{room.name}</p>
            <p className="text-[11px] text-muted">
              {guestName} · {reservation.adults} adults
              {reservation.children ? `, ${reservation.children} children` : ""}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-xs">
        <span className="text-muted">Booking total</span>
        <span className="font-semibold text-ink">
          {formatCurrency(reservation.totalAmount)}
        </span>
      </div>
      {reservation.balance > 0 ? (
        <div className="mt-2 flex items-center justify-between text-xs">
          <span className="text-muted">Outstanding balance</span>
          <span className="font-medium text-warning">
            {formatCurrency(reservation.balance)}
          </span>
        </div>
      ) : null}
    </Card>
  );
}
