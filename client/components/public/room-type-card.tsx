import { PropertyBackdrop } from "@/components/public/property-visual";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import type { Property, RoomType } from "@/types/domain";
import { BedDouble, Expand, ImageIcon, Users } from "lucide-react";
import Link from "next/link";

export function RoomTypeVisual({
  property,
  roomType,
  className = "h-40",
}: {
  property: Property;
  roomType: RoomType;
  className?: string;
}) {
  return (
    <PropertyBackdrop
      accent={property.accent}
      angle={135}
      className={className}
    >
      <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3">
        <p className="text-sm font-semibold text-white">{roomType.name}</p>
        <span className="flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2 py-1 text-[10px] text-white/75 backdrop-blur">
          <ImageIcon className="size-3" aria-hidden />
          {roomType.photos[0] ?? "Photo coming soon"}
        </span>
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
  return (
    <article
      className={`overflow-hidden rounded-card border border-line bg-surface shadow-subtle ${className ?? ""}`}
    >
      <RoomTypeVisual
        property={property}
        roomType={roomType}
        className="h-32"
      />
      <div className="p-4 sm:p-5">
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
        <p className="mt-3 text-xs leading-6 text-muted">
          {roomType.description}
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-muted">
          {roomType.capacity > 0 ? (
            <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
              <Users className="size-3.5" aria-hidden />
              Up to {roomType.capacity}{" "}
              {roomType.capacity === 1 ? "guest" : "guests"}
            </span>
          ) : null}
          <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
            <BedDouble className="size-3.5" aria-hidden />
            {roomType.bedConfiguration}
          </span>
          <span className="flex items-center gap-1.5 rounded-control bg-canvas px-2 py-1">
            <Expand className="size-3.5" aria-hidden />
            {roomType.sizeSqm} m²
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {roomType.amenities.slice(0, 4).map((amenity) => (
            <Badge key={amenity} tone="neutral">
              {amenity}
            </Badge>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4">
          <div>
            <p className="text-[10px] tracking-[0.12em] text-muted uppercase">
              Per night
            </p>
            <p className="text-lg font-semibold text-ink">
              {formatCurrency(nightlyRate)}
            </p>
            {total !== undefined ? (
              <p className="mt-0.5 text-[11px] text-muted">
                {formatCurrency(total)} total stay
              </p>
            ) : null}
          </div>
          {action ?? (
            <Link
              href={`/search?property=${property.slug}`}
              className={buttonStyles({ size: "sm" })}
            >
              Check availability
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
