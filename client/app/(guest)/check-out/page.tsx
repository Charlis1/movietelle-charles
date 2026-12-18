import { BookingLookupForm } from "@/components/guest/booking-lookup-form";
import { GuestContainer } from "@/components/layout/guest/guest-container";
import { GuestPageHeading } from "@/components/layout/guest/guest-page-heading";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Guest check-out",
};

export default function CheckOutStartPage() {
  return (
    <GuestContainer width="compact" className="py-10 sm:py-16">
      <GuestPageHeading
        eyebrow="Self check-out"
        title="Check out in a couple of minutes."
        description="Find your booking, confirm your departure, and let the team know everything is in order."
      />

      <div className="mx-auto grid max-w-3xl gap-5 md:grid-cols-[1.1fr_0.9fr]">
        <Card className="p-6 sm:p-7">
          <div className="flex items-center gap-2 text-primary">
            <LogOut className="size-4" aria-hidden />
            <h2 className="text-sm font-semibold">Find your booking</h2>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted">
            Use the same booking reference and email you used for check-in.
          </p>
          <div className="mt-6">
            <BookingLookupForm redirectBase="/check-out" />
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-sm font-semibold">Not checked in yet?</h2>
          <p className="mt-2 text-xs leading-5 text-muted">
            Complete check-in before using check-out.
          </p>
          <Link
            href="/check-in"
            className={buttonStyles({ size: "sm", className: "mt-5 text-xs" })}
          >
            Back to check-in
          </Link>
        </Card>
      </div>
    </GuestContainer>
  );
}
