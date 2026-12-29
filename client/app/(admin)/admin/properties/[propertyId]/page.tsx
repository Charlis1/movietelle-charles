import { HostDeskRedirect } from "@/components/admin/host-desk-redirect";
import { PageSkeleton } from "@/components/ui/skeleton";
import { Suspense } from "react";

async function PropertyRedirect({
  params,
}: {
  params: Promise<{ propertyId: string }>;
}) {
  const { propertyId } = await params;
  return (
    <HostDeskRedirect
      deskPath={`/admin/properties/${encodeURIComponent(propertyId)}`}
    />
  );
}

export default function PropertyPage({
  params,
}: {
  params: Promise<{ propertyId: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PropertyRedirect params={params} />
    </Suspense>
  );
}
