"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import { PublicPageHeading } from "@/components/layout/public/public-page-heading";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePublicHref } from "@/hooks/use-public-href";
import { BookingSearchForm } from "@/components/public/booking-search-form";
import { PropertyBackdrop } from "@/components/public/property-visual";
import { RoomTypeCard } from "@/components/public/room-type-card";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/format";
import type { Property } from "@/controllers/domain-types";
import {
  BedDouble,
  CalendarDays,
  Check,
  Expand,
  MapPin,
  Phone,
  Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

function isSafeImageSrc(value: string | undefined): value is string {
  if (!value) {
    return false;
  }
  return /^(\/(?!\/)|https?:\/\/)/i.test(value.trim());
}

function GalleryTile({
  property,
  item,
  index,
  className,
}: {
  property: Property;
  item: string;
  index: number;
  className: string;
}) {
  const isImage = isSafeImageSrc(item);
  return (
    <PropertyBackdrop
      accent={property.accent}
      angle={140 + index * 12}
      className={className}
    >
      {isImage ? (
        <>
          <Image
            src={item.trim()}
            alt={`${property.name} photo ${index + 1}`}
            fill
            sizes={
              index === 0
                ? "(max-width: 768px) 100vw, 66vw"
                : "(max-width: 768px) 100vw, 33vw"
            }
            unoptimized
            className="object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent"
            aria-hidden
          />
        </>
      ) : (
        <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-2">
          <span className="text-[11px] font-medium text-white/75">{item}</span>
          <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[9px] tracking-widest text-white/60 uppercase">
            Photo pending
          </span>
        </div>
      )}
    </PropertyBackdrop>
  );
}

function Gallery({ property }: { property: Property }) {
  const validPhotos = property.photos
    .map((p) => p.trim())
    .filter(isSafeImageSrc);
  if (validPhotos.length === 0) {
    return null;
  }
  const items = validPhotos.slice(0, 4);
  if (items.length === 1) {
    return (
      <GalleryTile
        property={property}
        item={items[0]}
        index={0}
        className="h-72 rounded-card border border-line sm:h-[360px]"
      />
    );
  }
  return (
    <div className="grid gap-2 sm:h-[360px] sm:grid-cols-3 sm:grid-rows-2 lg:h-[420px]">
      {items.map((item, index) => (
        <GalleryTile
          key={`${item}-${index}`}
          property={property}
          item={item}
          index={index}
          className={`rounded-card border border-line ${
            index === 0 ? "sm:col-span-2 sm:row-span-2" : ""
          } ${index === 0 ? "h-72 sm:h-full" : "h-32 sm:h-full"}`}
        />
      ))}
    </div>
  );
}

function RoomTypeCardSkeleton() {
  return (
    <article
      className="flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-subtle"
      aria-busy="true"
      aria-label="Loading room type"
    >
      <Skeleton className="h-40 w-full shrink-0 rounded-none" />
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-base font-semibold tracking-[-0.01em] text-ink">
          <Skeleton>Deluxe Queen Suite</Skeleton>
        </h3>
        <p className="mt-3 line-clamp-2 min-h-[3rem] text-xs leading-6 text-muted">
          <Skeleton className="block">
            Quiet corner suite with blackout curtains, work desk, and smart
            lock entry.
          </Skeleton>
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-muted">
          <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
            <Users className="size-3.5" aria-hidden />
            <Skeleton>Sleeps 2</Skeleton>
          </span>
          <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
            <BedDouble className="size-3.5" aria-hidden />
            <Skeleton>1 Queen Bed</Skeleton>
          </span>
          <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
            <Expand className="size-3.5" aria-hidden />
            <Skeleton>28 m²</Skeleton>
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge tone="neutral">
            <Skeleton>Wi-Fi</Skeleton>
          </Badge>
          <Badge tone="neutral">
            <Skeleton>Smart TV</Skeleton>
          </Badge>
        </div>
        <div className="mt-auto pt-5">
          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4">
            <div>
              <p className="text-[10px] tracking-[0.12em] text-muted uppercase">
                Per hour
              </p>
              <p className="text-lg font-semibold text-ink tabular-nums">
                <Skeleton>₱1,500</Skeleton>
              </p>
            </div>
            <span className="inline-flex h-8 items-center rounded-control border border-line bg-surface px-3 text-xs font-medium text-muted">
              Check dates
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function PublicPropertyDetail({ slug }: { slug: string }) {
  const { data, ready } = useAppData();
  const publicHref = usePublicHref();

  if (!ready) {
    return (
      <PublicContainer aria-busy="true" aria-label="Loading property details">
        <div className="flex flex-col gap-4 border-b border-mt-line pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-3xl">
            <Breadcrumbs
              items={[
                { label: "Properties", href: publicHref("/properties") },
                { label: "Loading…" },
              ]}
              tone="editorial"
            />
            <h1 className="mt-2 font-heading text-[clamp(30px,4vw,44px)] leading-[1.1] font-medium tracking-[-0.02em] text-mt-ink">
              <Skeleton>The Courtyard Makati</Skeleton>
            </h1>
            <p className="mt-2.5 text-[14.5px] leading-relaxed text-mt-muted">
              <Skeleton className="block">
                Thoughtfully kept suites in the heart of the city with flexible
                hourly stays and seamless digital check-in.
              </Skeleton>
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <div className="rounded-card border border-line bg-surface px-5 py-4 shadow-subtle">
              <p className="text-[10px] tracking-[0.12em] text-muted uppercase">
                Rooms from
              </p>
              <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">
                <Skeleton>₱1,500</Skeleton>
                <span className="text-xs font-normal text-muted"> / hour</span>
              </p>
              <p className="mt-1 text-[11px] text-muted">
                Check-in <Skeleton>14:00</Skeleton> · Check-out{" "}
                <Skeleton>12:00</Skeleton>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          <Badge tone="neutral">
            <Skeleton>Fast Wi-Fi</Skeleton>
          </Badge>
          <Badge tone="neutral">
            <Skeleton>Smart lock</Skeleton>
          </Badge>
          <Badge tone="neutral">
            <Skeleton>Air conditioning</Skeleton>
          </Badge>
          <Badge tone="neutral">
            <Skeleton>24/7 concierge</Skeleton>
          </Badge>
        </div>

        <div className="mt-6">
          <Skeleton className="h-72 w-full rounded-card sm:h-[360px]" />
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
          <div className="space-y-6">
            <section>
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink">
                Choose your room
              </h2>
              <p className="mt-1 text-sm text-muted">
                <Skeleton>3 room types</Skeleton> at this property. Each rate is
                per hour for up to the stated occupancy.
              </p>
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <RoomTypeCardSkeleton />
                <RoomTypeCardSkeleton />
              </div>
            </section>

            <Card>
              <CardHeader>
                <CardTitle>Good to know</CardTitle>
              </CardHeader>
              <CardBody className="grid gap-4 text-xs leading-6 text-muted sm:grid-cols-2">
                <div>
                  <p className="flex items-center gap-1.5 font-semibold text-ink">
                    <CalendarDays
                      className="size-3.5 text-primary"
                      aria-hidden
                    />
                    Arrival & departure
                  </p>
                  <p className="mt-1">
                    Check-in from <Skeleton>14:00</Skeleton>, check-out by{" "}
                    <Skeleton>12:00</Skeleton>. Times are shown in Philippine
                    time.
                  </p>
                </div>
                <div>
                  <p className="flex items-center gap-1.5 font-semibold text-ink">
                    <Users className="size-3.5 text-primary" aria-hidden />
                    Occupancy
                  </p>
                  <p className="mt-1">
                    Each room type lists its maximum occupancy. Children count
                    toward the room capacity.
                  </p>
                </div>
                <div>
                  <p className="flex items-center gap-1.5 font-semibold text-ink">
                    <BedDouble className="size-3.5 text-primary" aria-hidden />
                    Room features
                  </p>
                  <p className="mt-1">
                    <Skeleton>Fast Wi-Fi · Smart lock · Workspace</Skeleton>
                  </p>
                </div>
                <div>
                  <p className="flex items-center gap-1.5 font-semibold text-ink">
                    <Phone className="size-3.5 text-primary" aria-hidden />
                    Property manager
                  </p>
                  <p className="mt-1">
                    <Skeleton>Alex Rivera · +63 917 555 0101</Skeleton>
                  </p>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>House rules</CardTitle>
              </CardHeader>
              <CardBody>
                <ul className="grid gap-2 text-xs leading-6 text-muted sm:grid-cols-2">
                  <li className="flex gap-2">
                    <Check
                      className="mt-1 size-3.5 shrink-0 text-success"
                      aria-hidden
                    />
                    <Skeleton>No smoking inside rooms</Skeleton>
                  </li>
                  <li className="flex gap-2">
                    <Check
                      className="mt-1 size-3.5 shrink-0 text-success"
                      aria-hidden
                    />
                    <Skeleton>Quiet hours from 10:00 PM</Skeleton>
                  </li>
                </ul>
              </CardBody>
            </Card>
          </div>

          <aside className="lg:sticky lg:top-24">
            <BookingSearchForm
              initial={{ property: slug }}
              variant="card"
              layout="stacked"
              submitLabel="See available rooms"
            />
            <p className="mt-3 px-1 text-[11px] leading-5 text-muted">
              Availability is calculated from confirmed reservations, active
              booking holds, and rooms blocked for maintenance.
            </p>
          </aside>
        </div>
      </PublicContainer>
    );
  }

  const property = data.properties.find(
    (item) => item.slug === slug || item.id === slug,
  );

  if (!property) {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
        <Card>
          <EmptyState
            icon={<MapPin className="size-4" aria-hidden />}
            title="Property not found"
            description="This property may have been removed, or the link may be incorrect."
            action={
              <Link
                href={publicHref("/properties")}
                className={buttonStyles({ variant: "primary", size: "sm" })}
              >
                Browse all properties
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  const roomTypes = data.roomTypes.filter(
    (type) => type.propertyId === property.id,
  );
  const startingRate = roomTypes.length
    ? Math.min(...roomTypes.map((type) => type.baseRate))
    : 0;

  return (
    <PublicContainer>
      <PublicPageHeading
        breadcrumbs={[
          { label: "Properties", href: publicHref("/properties") },
          { label: property.name },
        ]}
        eyebrow={`${property.city}, ${property.province}`}
        title={property.name}
        description={property.description}
        actions={
          <div className="rounded-card border border-line bg-surface px-5 py-4 shadow-subtle">
            <p className="text-[10px] tracking-[0.12em] text-muted uppercase">
              Rooms from
            </p>
            <p className="mt-1 text-2xl font-semibold text-ink">
              {formatCurrency(startingRate)}
              <span className="text-xs font-normal text-muted"> / hour</span>
            </p>
            <p className="mt-1 text-[11px] text-muted">
              Check-in {property.checkInTime} · Check-out{" "}
              {property.checkOutTime}
            </p>
          </div>
        }
      />
      <div className="mt-4 flex flex-wrap gap-1.5">
        {property.amenities.map((amenity) => (
          <Badge key={amenity} tone="neutral">
            {amenity}
          </Badge>
        ))}
      </div>

      <div className="mt-6">
        <Gallery property={property} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-6">
          <section>
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink">
              Choose your room
            </h2>
            <p className="mt-1 text-sm text-muted">
              {roomTypes.length} room{" "}
              {roomTypes.length === 1 ? "type" : "types"} at this property. Each
              rate is per hour for up to the stated occupancy.
            </p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              {roomTypes.map((roomType) => (
                <RoomTypeCard
                  key={roomType.id}
                  roomType={roomType}
                  property={property}
                  hourlyRate={roomType.baseRate}
                  action={
                    <Link
                      href={publicHref(`/search?property=${property.slug}`)}
                      className={buttonStyles({ size: "sm" })}
                    >
                      Check dates
                    </Link>
                  }
                />
              ))}
            </div>
          </section>

          <Card>
            <CardHeader>
              <CardTitle>Good to know</CardTitle>
            </CardHeader>
            <CardBody className="grid gap-4 text-xs leading-6 text-muted sm:grid-cols-2">
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  <CalendarDays className="size-3.5 text-primary" aria-hidden />
                  Arrival & departure
                </p>
                <p className="mt-1">
                  Check-in from {property.checkInTime}, check-out by{" "}
                  {property.checkOutTime}. Times are shown in Philippine time.
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  <Users className="size-3.5 text-primary" aria-hidden />
                  Occupancy
                </p>
                <p className="mt-1">
                  Each room type lists its maximum occupancy. Children count
                  toward the room capacity.
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  <BedDouble className="size-3.5 text-primary" aria-hidden />
                  Room features
                </p>
                <p className="mt-1">
                  {property.amenities.slice(0, 4).join(" · ")}
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  <Phone className="size-3.5 text-primary" aria-hidden />
                  Property manager
                </p>
                <p className="mt-1">
                  {property.managerName} · {property.managerPhone}
                </p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>House rules</CardTitle>
            </CardHeader>
            <CardBody>
              <ul className="grid gap-2 text-xs leading-6 text-muted sm:grid-cols-2">
                {property.houseRules.map((rule) => (
                  <li key={rule} className="flex gap-2">
                    <Check
                      className="mt-1 size-3.5 shrink-0 text-success"
                      aria-hidden
                    />
                    {rule}
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </div>

        <aside className="lg:sticky lg:top-24">
          <BookingSearchForm
            initial={{ property: property.slug }}
            variant="card"
            layout="stacked"
            submitLabel="See available rooms"
          />
          <p className="mt-3 px-1 text-[11px] leading-5 text-muted">
            Availability is calculated from confirmed reservations, active
            booking holds, and rooms blocked for maintenance.
          </p>
        </aside>
      </div>
    </PublicContainer>
  );
}
