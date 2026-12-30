"use client";

import { PropertyBackdrop } from "@/components/public/property-visual";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { usePublicHref } from "@/hooks/use-public-href";
import { formatCurrency } from "@/lib/format";
import type { Property, RoomType } from "@/controllers/domain-types";
import { BedDouble, Expand, ImageIcon, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

function isSafeImageSrc(value: string | undefined): value is string {
  if (!value) {
    return false;
  }
  const trimmed = value.trim();
  return /^(\/(?!\/)|https?:\/\/)/i.test(trimmed);
}

export function RoomTypeVisual({
  property,
  roomType,
  className = "h-40",
}: {
  property: Property;
  roomType: RoomType;
  className?: string;
}) {
  const firstPhoto = roomType.photos[0]?.trim();
  const hasPhotoUrl = isSafeImageSrc(firstPhoto);

  return (
    <PropertyBackdrop
      accent={property.accent}
      angle={135}
      className={className}
    >
      {hasPhotoUrl ? (
        <>
          <Image
            src={firstPhoto}
            alt={roomType.name}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            unoptimized
            className="object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent"
            aria-hidden
          />
        </>
      ) : null}
      <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3">
        <p className="text-sm font-semibold text-white">{roomType.name}</p>
        {!hasPhotoUrl ? (
          <span className="flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2 py-1 text-[10px] text-white/75 backdrop-blur">
            <ImageIcon className="size-3" aria-hidden />
            {firstPhoto || "Photo coming soon"}
          </span>
        ) : null}
      </div>
    </PropertyBackdrop>
  );
}

export function RoomTypeCard({
  roomType,
  property,
  availableCount,
  nightlyRate,
  total,
  showProperty = false,
  action,
  className,
}: {
  roomType: RoomType;
  property: Property;
  availableCount?: number;
  nightlyRate: number;
  total?: number;
  showProperty?: boolean;
  action?: React.ReactNode;
  className?: string;
}) {
  const publicHref = usePublicHref();

  return (
    <article
      className={`flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-subtle ${className ?? ""}`}
    >
      <RoomTypeVisual property={property} roomType={roomType} />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold tracking-[-0.01em] text-ink">
              {roomType.name}
            </h3>
            {showProperty ? (
              <p className="mt-1 text-xs text-muted">
                {property.name} · {property.city}
              </p>
            ) : null}
          </div>
          {availableCount !== undefined ? (
            <Badge tone={availableCount > 0 ? "success" : "danger"}>
              {availableCount > 0
                ? `${availableCount} available`
                : "Fully booked"}
            </Badge>
          ) : null}
        </div>
        <p className="mt-3 line-clamp-2 min-h-[3rem] text-xs leading-6 text-muted">
          {roomType.description}
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-muted">
          <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
            <Users className="size-3.5" aria-hidden />
            Sleeps {roomType.capacity}
          </span>
          <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
            <BedDouble className="size-3.5" aria-hidden />
            {roomType.bedConfiguration}
          </span>
          {roomType.sizeSqm > 0 ? (
            <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
              <Expand className="size-3.5" aria-hidden />
              {roomType.sizeSqm} m²
            </span>
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {roomType.amenities.slice(0, 4).map((amenity) => (
            <Badge key={amenity} tone="neutral">
              {amenity}
            </Badge>
          ))}
        </div>
        <div className="mt-auto pt-5">
          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4">
            <div>
              <p className="text-[10px] tracking-[0.12em] text-muted uppercase">
                Per night
              </p>
              <p className="text-lg font-semibold text-ink tabular-nums">
                {formatCurrency(nightlyRate)}
              </p>
              {total !== undefined ? (
                <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                  {formatCurrency(total)} total stay
                </p>
              ) : null}
            </div>
            {action ?? (
              <Link
                href={publicHref(
                  `/search?property=${encodeURIComponent(property.slug)}`,
                )}
                className={buttonStyles({ size: "sm" })}
              >
                Check availability
              </Link>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
