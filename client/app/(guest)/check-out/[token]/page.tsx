import { CheckOutFlow } from "@/components/guest/check-out-flow";
import { GuestContainer } from "@/components/layout/guest/guest-container";
import { Skeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Guest check-out",
};

async function FlowContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <CheckOutFlow token={token} />;
}

export default function GuestCheckOutPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <GuestContainer className="py-12">
          <Skeleton className="h-96 rounded-card bg-surface" />
        </GuestContainer>
      }
    >
      <FlowContent params={params} />
    </Suspense>
  );
}
