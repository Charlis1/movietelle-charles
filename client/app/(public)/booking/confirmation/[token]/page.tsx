import { BookingConfirmation } from "@/components/public/booking-confirmation";
import { Skeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Booking confirmed",
  description: "Your Movietelle booking confirmation.",
};

async function Content({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <BookingConfirmation token={token} />;
}

export default function ConfirmationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-4xl px-5 py-12 sm:px-8">
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <Content params={params} />
    </Suspense>
  );
}
