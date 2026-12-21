"use client";

import { PageHeader } from "@/components/layout/page-header";
import { PropertyCreateDialog } from "@/components/properties/property-create-dialog";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { usePagination } from "@/hooks/use-pagination";
import { formatCurrency } from "@/lib/format";
import {
  BedDouble,
  Building2,
  KeyRound,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { DataEmptyState } from "@/components/ui/empty-state";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { PropertyListingStatus } from "@/types/domain";

function publicationBadgeTone(
  status: PropertyListingStatus,
): "neutral" | "primary" | "success" | "danger" {
  if (status === "approved") {
    return "success";
  }
  if (status === "pending") {
    return "primary";
  }
  if (status === "rejected") {
    return "danger";
  }
  return "neutral";
}

function publicationBadgeLabel(status: PropertyListingStatus): string {
  if (status === "approved") {
    return "Published";
  }
  if (status === "pending") {
    return "In review";
  }
  if (status === "rejected") {
    return "Rejected";
  }
  return "Draft";
}

export function PropertiesView() {
  const { data, ready } = useAppData();
  const deskHref = useHostDeskHref();
  const { selectedPropertyId, setSelectedPropertyId } = usePropertyFilter();
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const properties = useMemo(
    () =>
      data.properties
        .filter(
          (property) =>
            selectedPropertyId === "all" || property.id === selectedPropertyId,
        )
        .filter((property) => {
          const term = query.trim().toLowerCase();
          return (
            !term ||
            [
              property.name,
              property.city,
              property.province,
              property.address,
              property.managerName,
            ].some((value) => value.toLowerCase().includes(term))
          );
        }),
    [data.properties, selectedPropertyId, query],
  );

  const pagination = usePagination(properties, {
    resetKey: `${query}|${selectedPropertyId}`,
  });

  if (!ready) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-72 rounded-card bg-surface" />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Portfolio"
        title="Properties"
        description="Manage property settings, access instructions, and release conditions across your portfolio."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-3.5" aria-hidden />
              Add property
            </Button>
            <Button
              variant={selectedPropertyId === "all" ? "primary" : "secondary"}
              size="sm"
              onClick={() => setSelectedPropertyId("all")}
            >
              All properties
            </Button>
            <Link
              href={deskHref("/rooms")}
              className={buttonStyles({ size: "sm" })}
            >
              <BedDouble className="size-3.5" aria-hidden />
              Rooms
            </Link>
          </div>
        }
      />

      <SearchInput
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search properties…"
        aria-label="Search properties"
        className="w-full max-w-sm"
      />

      {properties.length ? (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {pagination.items.map((property) => {
              const rooms = data.rooms.filter(
                (room) => room.propertyId === property.id,
              );
              const reservations = data.reservations.filter(
                (reservation) =>
                  reservation.propertyId === property.id &&
                  !["cancelled", "expired"].includes(
                    reservation.operationalStatus,
                  ),
              );
              const readyRooms = rooms.filter(
                (room) => room.status === "ready",
              );
              const avgRate = rooms.length
                ? Math.round(
                    rooms.reduce((sum, room) => sum + room.ratePerNight, 0) /
                      rooms.length,
                  )
                : 0;
              return (
                <Card key={property.id} className="overflow-hidden">
                  <div
                    className="h-1.5"
                    style={{ backgroundColor: property.accent }}
                    aria-hidden
                  />
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-semibold tracking-[-0.01em] text-ink">
                          {property.name}
                        </h2>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                          <MapPin className="size-3.5" aria-hidden />
                          {property.city}, {property.province}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge
                          tone={publicationBadgeTone(
                            property.listingStatus ?? "draft",
                          )}
                        >
                          {publicationBadgeLabel(
                            property.listingStatus ?? "draft",
                          )}
                        </Badge>
                        <Badge tone="primary">{rooms.length} rooms</Badge>
                      </div>
                    </div>

                    <p className="mt-4 text-xs leading-6 text-muted">
                      {property.description}
                    </p>

                    <div className="mt-5 grid grid-cols-3 gap-3 border-y border-line py-4">
                      <div>
                        <p className="text-lg font-semibold text-ink">
                          {reservations.length}
                        </p>
                        <p className="text-[11px] text-muted">
                          Active bookings
                        </p>
                      </div>
                      <div>
                        <p className="text-lg font-semibold text-ink">
                          {readyRooms.length}
                        </p>
                        <p className="text-[11px] text-muted">Rooms ready</p>
                      </div>
                      <div>
                        <p className="text-lg font-semibold text-ink">
                          {formatCurrency(avgRate)}
                        </p>
                        <p className="text-[11px] text-muted">Avg. nightly</p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {property.amenities.slice(0, 4).map((amenity) => (
                        <Badge key={amenity} tone="neutral">
                          {amenity}
                        </Badge>
                      ))}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-muted">
                      <span className="flex items-center gap-1.5">
                        <Users className="size-3.5" aria-hidden />
                        {property.managerName}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <KeyRound className="size-3.5" aria-hidden />
                        {property.accessInstructions.length} access steps
                      </span>
                      <span className="flex items-center gap-1.5">
                        <ShieldCheck className="size-3.5" aria-hidden />
                        {property.releaseConditions.hoursBeforeArrival}h window
                      </span>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2">
                      <Link
                        href={deskHref(`/admin/properties/${property.id}`)}
                        className={buttonStyles({
                          variant: "primary",
                          size: "sm",
                        })}
                      >
                        <Building2 className="size-3.5" aria-hidden />
                        Manage
                      </Link>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            pageSize={pagination.pageSize}
            rangeStart={pagination.rangeStart}
            rangeEnd={pagination.rangeEnd}
            onPageChange={pagination.setPage}
            label="Property pagination"
          />
        </>
      ) : (
        <Card>
          <DataEmptyState
            hasFilters={Boolean(query.trim()) || selectedPropertyId !== "all"}
            onResetFilters={() => {
              setQuery("");
              setSelectedPropertyId("all");
            }}
            emptyIcon={<Building2 className="size-4" aria-hidden />}
            emptyTitle="No properties yet"
            emptyDescription="Create your first property to start managing rooms and bookings."
            emptyAction={
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="size-3.5" aria-hidden />
                Add property
              </Button>
            }
            filteredIcon={<Search className="size-4" aria-hidden />}
            filteredTitle="No properties found"
            filteredDescription="Try another search term or switch the property scope in the header."
          />
        </Card>
      )}

      <PropertyCreateDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}
