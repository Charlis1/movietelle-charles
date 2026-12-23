import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { BookingLookupForm } from "@/components/guest/booking-lookup-form";
import { GuestPageHeading } from "@/components/layout/guest/guest-page-heading";
import { PublicContainer } from "@/components/layout/public/public-container";
import {
  PublicActionLink,
  PublicBackLink,
} from "@/components/layout/public/public-page-heading";

export const metadata: Metadata = {
  title: "Guest check-out",
};

export default function CheckOutStartPage() {
  return (
    <PublicContainer>
      <GuestPageHeading
        breadcrumbs={[
          { label: "Self check-in", href: "/check-in" },
          { label: "Self check-out" },
        ]}
        eyebrow="Self check-out"
        title="Check out in a couple of minutes."
        description="Find your booking, confirm your departure, and let the team know everything is in order."
        actions={<PublicBackLink href="/check-in" label="Back to check-in" />}
      />

      <div className="grid gap-6 md:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-[14px] border border-mt-line bg-mt-surface p-6 shadow-[0_1px_2px_rgba(28,23,23,0.04)] sm:p-7">
          <div className="flex items-center gap-2 text-mt-burgundy">
            <LogOut className="size-4" aria-hidden />
            <h2 className="font-heading text-xl font-medium text-mt-ink">
              Find your booking
            </h2>
          </div>
          <p className="mt-2 text-[13.5px] leading-relaxed text-mt-muted">
            Use the same booking reference and email you used for check-in.
          </p>
          <div className="mt-5 border-t border-mt-line/70 pt-5">
            <BookingLookupForm redirectBase="/check-out" />
          </div>
        </div>

        <div className="rounded-[14px] border border-mt-line bg-mt-surface p-6 shadow-[0_1px_2px_rgba(28,23,23,0.04)] sm:p-7">
          <h2 className="font-heading text-xl font-medium text-mt-ink">
            Not checked in yet?
          </h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-mt-muted">
            Complete pre-arrival registration before using self check-out.
          </p>
          <div className="mt-5">
            <PublicActionLink href="/check-in" label="Go to check-in" />
          </div>
        </div>
      </div>
    </PublicContainer>
  );
}
