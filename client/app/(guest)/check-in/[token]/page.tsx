import { RegistrationWizard } from "@/components/guest/registration-wizard";
import { GuestContainer } from "@/components/layout/guest/guest-container";
import { Skeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Guest registration",
};

async function WizardContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <RegistrationWizard token={token} />;
}

export default function GuestRegistrationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <GuestContainer className="py-10">
          <Skeleton className="h-96 rounded-card bg-surface" />
        </GuestContainer>
      }
    >
      <WizardContent params={params} />
    </Suspense>
  );
}
