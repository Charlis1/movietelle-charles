"use client";

import { PageHeader } from "@/components/layout/page-header";
import { PropertyCreateDialog } from "@/components/properties/property-create-dialog";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataEmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { usePagination } from "@/hooks/use-pagination";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { PropertyListingStatus } from "@/controllers/domain-types";
import {
  Building2,
  ChevronRight,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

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

function PropertiesSkeleton() {
  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy="true"
      aria-label="Loading properties"
    >
      <div className="border-b border-line bg-canvas px-6 py-4 sm:px-7">
        <p className="font-mono text-[11px] tracking-[0.06em] uppercase">
          <Skeleton>Portfolio</Skeleton>
        </p>
        <h1 className="mt-1 font-sans text-xl font-semibold tracking-[-0.02em] sm:text-2xl">
          <Skeleton>Properties</Skeleton>
        </h1>
      </div>
      <div className="flex items-center justify-between gap-4 border-b border-line bg-surface px-6 py-3 sm:px-7">
        <p className="text-xs">
          <Skeleton>2 properties · 12 rooms</Skeleton>
        </p>
        <div className="h-9 w-64 max-w-full rounded-control border border-line bg-canvas px-3 py-2 text-sm">
          <Skeleton>Search properties...</Skeleton>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-px border-b border-line bg-line md:grid-cols-2">
        {[0, 1].map((item) => (
          <div key={item} className="bg-surface p-6 sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-xl font-normal">
                  <Skeleton>The Heritage Suites Makati</Skeleton>
                </h2>
                <p className="mt-1 text-xs">
                  <Skeleton>Makati City, Metro Manila</Skeleton>
                </p>
              </div>
              <span className="text-xs font-medium">
                <Skeleton>Published</Skeleton>
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed">
              <Skeleton as="div" className="block">
                Boutique short-term rental suites with self check-in and curated
                in-room amenities.
              </Skeleton>
            </p>
            <div className="mt-5 flex items-center gap-4 text-xs">
              <Skeleton>6 rooms</Skeleton>
              <Skeleton>Check-in 14:00</Skeleton>
              <Skeleton>Check-out 12:00</Skeleton>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PropertiesView() {
  const { data, ready } = useAppData();
  const { isAdminOrOwner } = useActiveOrganizationRole();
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

  const totalRoomsInView = useMemo(() => {
    const ids = new Set(properties.map((property) => property.id));
    return data.rooms.filter((room) => ids.has(room.propertyId)).length;
  }, [data.rooms, properties]);

  const pagination = usePagination(properties, {
    pageSize: 6,
    resetKey: `${query}|${selectedPropertyId}`,
  });

  if (!ready) {
    return <PropertiesSkeleton />;
  }

  return (
    <div className="flex flex-1 flex-col bg-canvas">
      <PageHeader
        variant="full-bleed"
        eyebrow="Portfolio"
        title="Properties"
        actions={
          isAdminOrOwner ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCreateOpen(true)}
              className="text-xs"
            >
              <Plus className="size-3.5" aria-hidden />
              Add property
            </Button>
          ) : undefined
        }
      />

      <section
        aria-label="Portfolio summary and search"
        className="flex flex-col justify-between gap-2 border-b border-line bg-surface px-6 py-2.5 sm:flex-row sm:items-center sm:px-7"
      >
        <p className="text-xs whitespace-nowrap text-muted tabular-nums">
          {formatNumber(properties.length)} properties ·{" "}
          {formatNumber(totalRoomsInView)} rooms total
        </p>
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search properties…"
          aria-label="Search properties"
          className="w-full sm:w-72"
          inputClassName="h-8 pl-8 text-base sm:text-xs"
        />
      </section>

      {properties.length ? (
        <>
          <section
            aria-label="Properties list"
            className="border-b border-line bg-line"
          >
            <div className="grid grid-cols-1 gap-px md:grid-cols-2">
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

                const propertyName = property.name?.trim() ?? "";
                const location = [property.city, property.province]
                  .map((value) => value?.trim())
                  .filter(Boolean)
                  .join(", ");
                const locationAndRooms = [
                  location,
                  `${formatNumber(rooms.length)} rooms`,
                ]
                  .filter(Boolean)
                  .join(" · ");
                const description = property.description?.trim() ?? "";
                const amenitiesLine = (property.amenities ?? [])
                  .slice(0, 4)
                  .map((item) => item.trim())
                  .filter(Boolean)
                  .join(" · ");
                const managerName = property.managerName?.trim() ?? "";
                const hoursWindow =
                  property.releaseConditions?.hoursBeforeArrival;

                return (
                  <article
                    key={property.id}
                    className="flex flex-col justify-between gap-5 bg-surface p-6 sm:p-7"
                  >
                    <div className="flex flex-col gap-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <h2
                            title={propertyName || undefined}
                            className="truncate font-heading text-xl leading-snug font-normal text-ink"
                          >
                            {propertyName || "—"}
                          </h2>
                          <p
                            title={locationAndRooms || undefined}
                            className="mt-1 truncate text-xs text-muted tabular-nums"
                          >
                            {locationAndRooms || "—"}
                          </p>
                        </div>
                        <Badge
                          variant="flat"
                          tone={publicationBadgeTone(
                            property.listingStatus ?? "draft",
                          )}
                          className="shrink-0"
                        >
                          {publicationBadgeLabel(
                            property.listingStatus ?? "draft",
                          )}
                        </Badge>
                      </div>

                      <p
                        title={description || undefined}
                        className="line-clamp-2 text-[13px] leading-6 text-muted"
                      >
                        {description || "—"}
                      </p>

                      <div className="grid grid-cols-3 gap-4 border-y border-line py-4">
                        <div>
                          <p className="text-xl font-medium text-ink tabular-nums">
                            {formatNumber(reservations.length)}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            Active bookings
                          </p>
                        </div>
                        <div>
                          <p className="text-xl font-medium text-ink tabular-nums">
                            {formatNumber(readyRooms.length)}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            Rooms ready
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="break-words text-lg font-medium text-ink tabular-nums sm:text-xl">
                            {formatCurrency(avgRate)}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            Avg. nightly
                          </p>
                        </div>
                      </div>

                      <p
                        title={amenitiesLine || undefined}
                        className="truncate text-xs text-muted"
                      >
                        {amenitiesLine || "—"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted tabular-nums">
                        {managerName ? (
                          <span className="inline-flex items-center gap-1">
                            <Users className="size-3.5 shrink-0" aria-hidden />
                            <span
                              title={managerName}
                              className="max-w-[160px] truncate"
                            >
                              {managerName}
                            </span>
                          </span>
                        ) : null}
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <KeyRound className="size-3.5 shrink-0" aria-hidden />
                          {property.accessInstructions.length} access steps
                        </span>
                        {typeof hoursWindow === "number" &&
                        Number.isFinite(hoursWindow) ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <ShieldCheck
                              className="size-3.5 shrink-0"
                              aria-hidden
                            />
                            {hoursWindow}h window
                          </span>
                        ) : null}
                      </div>

                      <Link
                        href={deskHref(`/admin/properties/${property.id}`)}
                        className="inline-flex items-center gap-0.5 text-xs font-medium whitespace-nowrap text-ink transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
                      >
                        Manage
                        <ChevronRight className="size-3.5" aria-hidden />
                      </Link>
                    </div>
                  </article>
                );
              })}

              {pagination.items.length % 2 === 1 ? (
                <div aria-hidden className="hidden bg-canvas md:block" />
              ) : null}
            </div>
          </section>

          <Pagination
            variant="full-bleed"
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
        <div className="border-b border-line bg-surface px-6 py-10 sm:px-7">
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
              isAdminOrOwner ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" aria-hidden />
                  Add property
                </Button>
              ) : undefined
            }
            filteredIcon={<Search className="size-4" aria-hidden />}
            filteredTitle="No properties found"
            filteredDescription="Try another search term or switch the property scope in the header."
          />
        </div>
      )}

      <PropertyCreateDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}
