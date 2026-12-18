import { CheckoutView } from "@/components/public/checkout-view";
import { PageSkeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Complete your Movietelle booking.",
};

async function Content({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  return <CheckoutView roomTypeId={roomId} />;
}

export default function CheckoutPage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton contentClassName="h-[680px]" />}>
      <Content params={params} />
    </Suspense>
  );
}
