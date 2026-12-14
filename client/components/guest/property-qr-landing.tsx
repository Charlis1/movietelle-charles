"use client";

import Link from "next/link";
import { Building2, MapPin, ShieldCheck } from "lucide-react";
import { BookingLookupForm } from "@/components/guest/booking-lookup-form";
import { useAppData } from "@/components/providers/app-data-provider";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export function PropertyQrLanding({ propertyId }: { propertyId: string }) {
  const { data } = useAppData();
  const property = data.properties.find((item) => item.id === propertyId);

  if (!property) {
    return (
      <EmptyState
        title="Property not found"
        description="This QR code does not match an active property."
        action={
          <Link
            href="/check-in"
            className="text-xs font-medium text-primary underline"
          >
            Go to booking lookup
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-8 sm:py-14">
      <div className="mb-8 text-center">
        <Badge tone="primary" className="mb-3">
          <ShieldCheck className="size-3" aria-hidden />
          Property QR code
        </Badge>
        <h1 className="text-3xl font-semibold tracking-[-0.04em] text-ink sm:text-4xl">
          {property.name}
        </h1>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-sm text-muted">
          <MapPin className="size-3.5" aria-hidden />
          {property.city}, {property.province}
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center gap-2 text-primary">
            <Building2 className="size-4" aria-hidden />
            <h2 className="text-sm font-semibold">Verify your booking</h2>
          </div>
          <p className="mt-2 text-xs leading-6 text-muted">
            This is a shared property code. It starts a secure lookup — it does
            not identify you or grant room access. Confirm your details below.
          </p>
          <div className="mt-6">
            <BookingLookupForm propertyId={property.id} />
          </div>
        </Card>

        <div className="flex flex-col gap-5">
          <Card className="p-6">
            <h2 className="text-sm font-semibold text-ink">
              About this property
            </h2>
            <p className="mt-2 text-xs leading-6 text-muted">
              {property.description}
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {property.amenities.slice(0, 5).map((amenity) => (
                <Badge key={amenity}>{amenity}</Badge>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
