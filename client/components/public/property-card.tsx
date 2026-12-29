import { PropertyBackdrop } from "@/components/public/property-visual";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import { useOrganizationScope } from "@/components/providers/organization-provider";
import type { Property } from "@/controllers/domain-types";
import { ArrowRight, BedDouble, MapPin } from "lucide-react";
import Link from "next/link";

export function PropertyVisual({
  property,
  className = "h-44",
  label,
}: {
  property: Property;
  className?: string;
  label?: string;
}) {
  return (
    <PropertyBackdrop accent={property.accent} className={className}>
      <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.16em] text-white/60 uppercase">
            {label ?? property.city}
          </p>
          <p className="mt-1 text-lg font-semibold tracking-[-0.02em] text-white">
            {property.name}
          </p>
        </div>
        <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[10px] font-medium text-white/80 backdrop-blur">
          {property.photos[0] ?? "Coming soon"}
        </span>
      </div>
    </PropertyBackdrop>
  );
}

export function PropertyCard({
  property,
  startingRate,
  roomTypeCount,
  className,
}: {
  property: Property;
  startingRate: number;
  roomTypeCount: number;
  className?: string;
}) {
  const { publicBasePath } = useOrganizationScope();
  const propertyHref = `${publicBasePath}/properties/${property.slug}`;

  return (
    <article
      className={`overflow-hidden rounded-card border border-line bg-surface shadow-subtle ${className ?? ""}`}
    >
      <PropertyVisual property={property} className="h-52" />
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold tracking-[-0.01em] text-ink">
              <Link
                href={propertyHref}
                className="transition-colors hover:text-primary"
              >
                {property.name}
              </Link>
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
              <MapPin className="size-3.5" aria-hidden />
              {property.city}, {property.province}
            </p>
          </div>
          <Badge tone="primary">
            <BedDouble className="size-3" aria-hidden />
            {roomTypeCount} room {roomTypeCount === 1 ? "type" : "types"}
          </Badge>
        </div>
        <p className="mt-3 line-clamp-2 text-xs leading-6 text-muted">
          {property.description}
        </p>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {property.amenities.slice(0, 4).map((amenity) => (
            <Badge key={amenity} tone="neutral">
              {amenity}
            </Badge>
          ))}
        </div>
        <div className="mt-5 flex items-end justify-between gap-3 border-t border-line pt-4">
          <div>
            <p className="text-[10px] tracking-[0.12em] text-muted uppercase">
              From
            </p>
            <p className="text-lg font-semibold text-ink">
              {formatCurrency(startingRate)}
              <span className="text-xs font-normal text-muted"> / night</span>
            </p>
          </div>
          <Link href={propertyHref} className={buttonStyles({ size: "sm" })}>
            View property <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  );
}
