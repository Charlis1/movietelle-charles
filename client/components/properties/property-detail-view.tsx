"use client";

import { PageHeader } from "@/components/layout/page-header";
import { PropertyEditDialog } from "@/components/properties/property-edit-dialog";
import { PropertyPublicationPanel } from "@/components/properties/property-publication-panel";
import { useAppData } from "@/components/providers/app-data-provider";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { formatDate } from "@/lib/dates";
import { formatCurrency, humanize } from "@/lib/format";
import {
  BedDouble,
  CalendarDays,
  ChevronRight,
  KeyRound,
  MapPin,
  Pencil,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import Link from "next/link";
import { useState } from "react";

function PropertyDetailSkeleton() {
  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy="true"
      aria-label="Loading property details"
    >
      <div className="border-b border-line bg-canvas px-6 py-4 sm:px-7">
        <Skeleton className="h-3 w-28 rounded-control" />
        <Skeleton className="mt-2 h-7 w-56 rounded-control" />
      </div>
      <div className="grid grid-cols-2 divide-y divide-line border-b border-line bg-surface lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="px-6 py-4 sm:px-7">
            <Skeleton className="h-7 w-20 rounded-control" />
            <Skeleton className="mt-2 h-3 w-24 rounded-control" />
          </div>
        ))}
      </div>
      <div className="grid divide-y divide-line border-b border-line bg-surface lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="space-y-3 px-6 py-5 sm:px-7">
          <Skeleton className="h-4 w-32 rounded-control" />
          <Skeleton className="h-24 w-full rounded-control" />
        </div>
        <div className="space-y-3 px-6 py-5 sm:px-7">
          <Skeleton className="h-4 w-44 rounded-control" />
          <Skeleton className="h-24 w-full rounded-control" />
        </div>
      </div>
    </div>
  );
}

export function PropertyDetailView({ propertyId }: { propertyId: string }) {
  const { data, ready } = useAppData();
  const deskHref = useHostDeskHref();
  const [editing, setEditing] = useState(false);

  if (!ready) {
    return <PropertyDetailSkeleton />;
  }

  const property = data.properties.find((item) => item.id === propertyId);

  if (!property) {
    return (
      <div className="border-b border-line bg-surface px-6 py-12 sm:px-7">
        <EmptyState
          icon={<MapPin className="size-4" aria-hidden />}
          title="Property not found"
          description="This property is not in the workspace or may have been removed."
          action={
            <Link
              href={deskHref("/admin/properties")}
              className={buttonStyles({ variant: "primary", size: "sm" })}
            >
              Back to properties
            </Link>
          }
        />
      </div>
    );
  }

  const rooms = data.rooms.filter((room) => room.propertyId === property.id);
  const reservations = data.reservations
    .filter(
      (reservation) =>
        reservation.propertyId === property.id &&
        !["cancelled", "expired"].includes(reservation.operationalStatus),
    )
    .toSorted((a, b) => a.checkIn.localeCompare(b.checkIn));
  const readyRoomsCount = rooms.filter(
    (room) => room.status === "ready",
  ).length;
  const averageNightlyRate = rooms.length
    ? Math.round(
        rooms.reduce((sum, room) => sum + room.ratePerNight, 0) / rooms.length,
      )
    : 0;

  return (
    <div className="flex flex-1 flex-col bg-canvas">
      <PageHeader
        variant="full-bleed"
        breadcrumbs={[
          { label: "Properties", href: deskHref("/admin/properties") },
          { label: property.name },
        ]}
        eyebrow={property.city}
        title={property.name}
        description={property.description}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEditing(true)}
          >
            <Pencil className="size-3.5" aria-hidden />
            Edit settings
          </Button>
        }
      />

      <dl className="grid grid-cols-2 divide-y divide-line border-b border-line bg-surface lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="px-6 py-4 sm:px-7">
          <dt className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Rooms
          </dt>
          <dd className="mt-1 font-heading text-2xl font-normal text-ink tabular-nums">
            {rooms.length}
          </dd>
        </div>
        <div className="px-6 py-4 sm:px-7">
          <dt className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Active bookings
          </dt>
          <dd className="mt-1 font-heading text-2xl font-normal text-ink tabular-nums">
            {reservations.length}
          </dd>
        </div>
        <div className="px-6 py-4 sm:px-7">
          <dt className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Rooms ready
          </dt>
          <dd className="mt-1 font-heading text-2xl font-normal text-ink tabular-nums">
            {readyRoomsCount}
          </dd>
        </div>
        <div className="px-6 py-4 sm:px-7">
          <dt className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Avg. nightly rate
          </dt>
          <dd className="mt-1 font-heading text-2xl font-normal text-ink tabular-nums">
            {formatCurrency(averageNightlyRate)}
          </dd>
        </div>
      </dl>

      <PropertyPublicationPanel propertyId={property.id} />

      <div className="grid divide-y divide-line border-b border-line bg-surface lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <section className="px-6 py-5 sm:px-7">
          <h2 className="font-sans text-sm font-semibold tracking-[-0.01em] text-ink">
            Property details
          </h2>
          <div className="mt-4 space-y-3 text-xs">
            <div className="flex items-start gap-2.5">
              <MapPin
                className="mt-0.5 size-3.5 shrink-0 text-primary"
                aria-hidden
              />
              <div>
                <p className="font-medium text-ink">{property.address}</p>
                <p className="text-muted">
                  {property.city}, {property.province}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Users
                className="mt-0.5 size-3.5 shrink-0 text-primary"
                aria-hidden
              />
              <div>
                <p className="font-medium text-ink">{property.managerName}</p>
                <p className="text-muted">{property.managerPhone}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <CalendarDays
                className="mt-0.5 size-3.5 shrink-0 text-primary"
                aria-hidden
              />
              <div>
                <p className="font-medium text-ink">
                  Check-in {property.checkInTime} · Check-out{""}
                  {property.checkOutTime}
                </p>
                <p className="text-muted">Times shown in Philippine time</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {property.amenities.map((amenity) => (
                <Badge key={amenity} variant="flat" tone="neutral">
                  {amenity}
                </Badge>
              ))}
            </div>
          </div>
        </section>

        <section className="px-6 py-5 sm:px-7">
          <h2 className="font-sans text-sm font-semibold tracking-[-0.01em] text-ink">
            Access &amp; release conditions
          </h2>
          <div className="mt-4 space-y-2">
            {property.accessInstructions.map((instruction) => (
              <div
                key={instruction.id}
                className="rounded-control border border-line bg-canvas/40 p-3"
              >
                <div className="flex items-center gap-2">
                  <KeyRound className="size-3.5 text-primary" aria-hidden />
                  <p className="text-xs font-medium text-ink">
                    {instruction.label}
                  </p>
                  <Badge variant="flat" tone="neutral" className="ml-auto">
                    {humanize(instruction.type)}
                  </Badge>
                </div>
                <p className="mt-1.5 text-[11px] leading-5 text-muted">
                  {instruction.details}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-start gap-2.5 rounded-control border border-primary/15 bg-primary/5 p-3">
            <ShieldCheck
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden
            />
            <div className="text-[11px] leading-5 text-muted">
              <p className="font-medium text-ink">Release gates</p>
              <p>
                Registration:{""}
                {property.releaseConditions.requireRegistrationSubmitted
                  ? "required"
                  : "not required"}
                {""}· ID review:{""}
                {property.releaseConditions.requireIdentityReviewed
                  ? "required"
                  : "not required"}
                {""}· Payment:{""}
                {property.releaseConditions.requirePaymentCleared
                  ? "required"
                  : "not required"}
              </p>
              <p>
                Window: {property.releaseConditions.hoursBeforeArrival} hours
                before arrival
              </p>
            </div>
          </div>
        </section>
      </div>

      <section className="border-b border-line bg-surface">
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4 sm:px-7">
          <div>
            <h2 className="font-sans text-sm font-semibold tracking-[-0.01em] text-ink">
              Rooms
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Status changes are available on the rooms page.
            </p>
          </div>
          <Link
            href={`${deskHref("/rooms")}?propertyId=${encodeURIComponent(property.id)}`}
            className="text-xs font-medium text-primary hover:underline"
          >
            Manage rooms
          </Link>
        </div>
        {rooms.length ? (
          <Table variant="full-bleed">
            <Thead>
              <tr>
                <Th>Room</Th>
                <Th>Type</Th>
                <Th>Capacity</Th>
                <Th>Rate</Th>
                <Th>Status</Th>
              </tr>
            </Thead>
            <Tbody>
              {rooms.map((room) => (
                <Tr key={room.id}>
                  <Td className="text-[13px] font-medium text-ink">
                    {room.name}
                  </Td>
                  <Td className="text-[13px] text-muted">
                    {room.type} · {room.floor}
                  </Td>
                  <Td className="text-[13px] text-muted">
                    {room.capacity} guests
                  </Td>
                  <Td className="text-[13px] text-ink tabular-nums">
                    {formatCurrency(room.ratePerNight)}
                  </Td>
                  <Td>
                    <StatusBadge status={room.status} variant="flat" />
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        ) : (
          <div className="px-6 py-10 sm:px-7">
            <EmptyState
              icon={<BedDouble className="size-4" aria-hidden />}
              title="No rooms yet"
              description="Add at least one room so guests can search availability and book this property."
              action={
                <Link
                  href={`${deskHref("/rooms")}?addRoom=1&propertyId=${encodeURIComponent(property.id)}`}
                  className={buttonStyles({ variant: "primary", size: "sm" })}
                >
                  Add room
                </Link>
              }
            />
          </div>
        )}
      </section>

      <section className="border-b border-line bg-surface">
        <div className="border-b border-line px-6 py-4 sm:px-7">
          <h2 className="font-sans text-sm font-semibold tracking-[-0.01em] text-ink">
            Upcoming reservations
          </h2>
        </div>
        {reservations.length ? (
          <Table variant="full-bleed">
            <Thead>
              <tr>
                <Th>Code</Th>
                <Th>Guest</Th>
                <Th>Arrival</Th>
                <Th>Room</Th>
                <Th>Status</Th>
                <Th className="text-right">Open</Th>
              </tr>
            </Thead>
            <Tbody>
              {reservations.slice(0, 8).map((reservation) => {
                const guest = data.guests.find(
                  (item) => item.id === reservation.guestId,
                );
                const room = data.rooms.find(
                  (item) => item.id === reservation.roomId,
                );
                return (
                  <Tr key={reservation.id}>
                    <Td className="font-mono text-xs text-ink">
                      {reservation.code}
                    </Td>
                    <Td className="text-[13px] text-ink">
                      {guest?.fullName ?? "—"}
                    </Td>
                    <Td className="text-[13px] text-muted">
                      {formatDate(reservation.checkIn)}
                    </Td>
                    <Td className="text-[13px] text-muted">
                      {room?.name ?? "—"}
                    </Td>
                    <Td>
                      <StatusBadge
                        status={reservation.operationalStatus}
                        variant="flat"
                      />
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`${deskHref("/reservations")}?reservation=${reservation.id}`}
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
          <div className="px-6 py-10 sm:px-7">
            <EmptyState
              icon={<CalendarDays className="size-4" aria-hidden />}
              title="No active reservations"
              description="Bookings for this property will appear here."
            />
          </div>
        )}
      </section>

      <section className="border-b border-line bg-surface px-6 py-5 sm:px-7">
        <h2 className="font-sans text-sm font-semibold tracking-[-0.01em] text-ink">
          House rules
        </h2>
        <ul className="mt-3 space-y-2 text-xs leading-6 text-muted">
          {property.houseRules.map((rule) => (
            <li key={rule} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
              {rule}
            </li>
          ))}
        </ul>
      </section>

      <PropertyEditDialog
        property={property}
        open={editing}
        onClose={() => setEditing(false)}
      />
    </div>
  );
}
