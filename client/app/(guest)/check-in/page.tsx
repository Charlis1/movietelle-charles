import { BookingLookupForm } from "@/components/guest/booking-lookup-form";
import { GuestContainer } from "@/components/layout/guest/guest-container";
import { GuestPageHeading } from "@/components/layout/guest/guest-page-heading";
import { Card } from "@/components/ui/card";
import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";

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

      <div className="mx-auto max-w-xl">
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
      </div>
    </GuestContainer>
  );
}
