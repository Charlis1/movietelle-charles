"use client";

import { PageHeader } from "@/components/layout/page-header";
import { PropertyEditDialog } from "@/components/properties/property-edit-dialog";
import { PropertyPublicationPanel } from "@/components/properties/property-publication-panel";
import { useAppData } from "@/components/providers/app-data-provider";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/skeleton";
import { StatCard, StatCardGroup } from "@/components/ui/stat-card";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { formatDate } from "@/lib/dates";
import { formatCurrency, humanize } from "@/lib/format";
import {
  ArrowLeft,
  BedDouble,
  CalendarDays,
  KeyRound,
  MapPin,
  Pencil,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import Link from "next/link";
import { useState } from "react";

export function PropertyDetailView({ propertyId }: { propertyId: string }) {
  const { data, ready } = useAppData();
  const deskHref = useHostDeskHref();
  const [editing, setEditing] = useState(false);

  if (!ready) {
    return <PageSkeleton />;
  }

  const property = data.properties.find((item) => item.id === propertyId);

  if (!property) {
    return (
      <Card>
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
      </Card>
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

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={deskHref("/admin/properties")}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-primary"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        All properties
      </Link>

      <PageHeader
        eyebrow={property.city}
        title={property.name}
        description={property.description}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditing(true)}
            >
              <Pencil className="size-3.5" aria-hidden />
              Edit settings
            </Button>
          </>
        }
      />

      <PropertyPublicationPanel propertyId={property.id} />

      <StatCardGroup columns={4}>
        <StatCard
          compact
          label="Rooms"
          value={rooms.length}
          icon={BedDouble}
          tone="primary"
        />
        <StatCard
          compact
          label="Active bookings"
          value={reservations.length}
          icon={CalendarDays}
          tone="info"
        />
        <StatCard
          compact
          label="Rooms ready"
          value={rooms.filter((room) => room.status === "ready").length}
          icon={Users}
          tone="success"
        />
        <StatCard
          compact
          label="Avg. nightly rate"
          value={formatCurrency(
            rooms.length
              ? Math.round(
                  rooms.reduce((sum, room) => sum + room.ratePerNight, 0) /
                    rooms.length,
                )
              : 0,
          )}
          icon={KeyRound}
          tone="warning"
        />
      </StatCardGroup>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Property details</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3 text-xs">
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
                  Check-in {property.checkInTime} · Check-out{" "}
                  {property.checkOutTime}
                </p>
                <p className="text-muted">Times shown in Philippine time</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {property.amenities.map((amenity) => (
                <Badge key={amenity} tone="neutral">
                  {amenity}
                </Badge>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Access & release conditions</CardTitle>
          </CardHeader>
          <CardBody>
            <div className="space-y-2">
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
                    <Badge tone="neutral" className="ml-auto">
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
                  Registration:{" "}
                  {property.releaseConditions.requireRegistrationSubmitted
                    ? "required"
                    : "not required"}{" "}
                  · ID review:{" "}
                  {property.releaseConditions.requireIdentityReviewed
                    ? "required"
                    : "not required"}{" "}
                  · Payment:{" "}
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
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Rooms</CardTitle>
            <p className="mt-1 text-xs text-muted">
              Status changes are available on the rooms page.
            </p>
          </div>
          <Link
            href={`${deskHref("/rooms")}?propertyId=${encodeURIComponent(property.id)}`}
            className="text-xs font-medium text-primary hover:underline"
          >
            Manage rooms
          </Link>
        </CardHeader>
        {rooms.length ? (
          <Table>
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
                  <Td className="text-[13px] text-ink">
                    {formatCurrency(room.ratePerNight)}
                  </Td>
                  <Td>
                    <StatusBadge status={room.status} />
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        ) : (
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
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Upcoming reservations</CardTitle>
        </CardHeader>
        {reservations.length ? (
          <Table>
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
                      <StatusBadge status={reservation.operationalStatus} />
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`${deskHref("/reservations")}?reservation=${reservation.id}`}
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
            title="No active reservations"
            description="Bookings for this property will appear here."
          />
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>House rules</CardTitle>
        </CardHeader>
        <CardBody>
          <ul className="space-y-2 text-xs leading-6 text-muted">
            {property.houseRules.map((rule) => (
              <li key={rule} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                {rule}
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <PropertyEditDialog
        property={property}
        open={editing}
        onClose={() => setEditing(false)}
      />
    </div>
  );
}
