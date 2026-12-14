import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, QrCode, ShieldCheck } from "lucide-react";
import { BookingLookupForm } from "@/components/guest/booking-lookup-form";
import { GuestContainer } from "@/components/layout/guest/guest-container";
import { GuestPageHeading } from "@/components/layout/guest/guest-page-heading";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Guest check-in",
};

export default function CheckInStartPage() {
  return (
    <GuestContainer className="py-10 sm:py-16">
      <GuestPageHeading
        eyebrow="Self check-in"
        title="Welcome. Let's get you settled in."
        description="Register before you arrive, or complete the same short form at the property. It takes about four minutes."
      />

      <div className="mx-auto grid max-w-4xl gap-5 md:grid-cols-[1.05fr_0.95fr]">
        <Card className="p-6 sm:p-7">
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="size-4" aria-hidden />
            <h2 className="text-sm font-semibold">Find your booking</h2>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted">
            Enter the reference in your confirmation email and the email used
            for the reservation. We verify the match before showing any personal
            details.
          </p>
          <div className="mt-6">
            <BookingLookupForm />
          </div>
        </Card>

        <div className="flex flex-col gap-5">
          <Card className="p-6">
            <div className="flex items-center gap-2 text-primary">
              <QrCode className="size-4" aria-hidden />
              <h2 className="text-sm font-semibold">Arriving via QR code?</h2>
            </div>
            <p className="mt-2 text-xs leading-6 text-muted">
              A property QR code opens a booking lookup first. It never unlocks
              a reservation by itself. After verification, you will use the same
              registration flow shown here.
            </p>
            <Link
              href="/qr/prop-bgc"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              Preview a property QR page{" "}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </Card>
        </div>
      </div>
    </GuestContainer>
  );
}
