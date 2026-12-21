import { PublicPropertyDetail } from "@/components/public/property-detail";
import { PageSkeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Property details",
};

async function Content({
  params,
}: {
  params: Promise<{ propertySlug: string }>;
}) {
  const { propertySlug } = await params;
  return <PublicPropertyDetail slug={propertySlug} />;
}

export default function HostPropertyPage({
  params,
}: {
  params: Promise<{ propertySlug: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton contentClassName="h-[640px]" />}>
      <Content params={params} />
    </Suspense>
  );
}
