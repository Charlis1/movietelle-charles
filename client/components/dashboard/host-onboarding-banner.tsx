"use client";

import { useOrganizationScope } from "@/components/providers/organization-provider";
import { useAppData } from "@/components/providers/app-data-provider";
import { buttonStyles } from "@/components/ui/button";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { cn } from "@/lib/cn";
import { Check, Circle } from "lucide-react";
import Link from "next/link";

type StepState = "done" | "current" | "upcoming";

function StepRow({
  state,
  title,
  description,
  action,
}: {
  state: StepState;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  const Icon = state === "done" ? Check : Circle;
  return (
    <li
      className={cn(
        "flex gap-3 rounded-control border border-line/80 bg-surface/60 p-4",
        state === "current" && "border-primary/30 bg-primary/5",
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          state === "done" && "text-success",
          state === "current" && "text-primary",
          state === "upcoming" && "text-muted",
        )}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="mt-1 text-sm text-muted">{description}</p>
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </li>
  );
}

export function HostOnboardingBanner() {
  const { data } = useAppData();
  const { hostSlug, publicBasePath } = useOrganizationScope();
  const deskHref = useHostDeskHref();

  const hasProperty = data.properties.length > 0;
  const hasRooms = data.rooms.length > 0;

  const publishedCount = data.properties.filter(
    (property) => property.listingStatus === "approved",
  ).length;
  const hasSubmittedCatalog = hasProperty && hasRooms && publishedCount > 0;

  if (hasSubmittedCatalog) {
    return null;
  }

  const propertyState: StepState = hasProperty ? "done" : "current";
  const roomsState: StepState = hasRooms
    ? "done"
    : hasProperty
      ? "current"
      : "upcoming";
  const publicationState: StepState =
    publishedCount > 0
      ? "done"
      : hasProperty && hasRooms
        ? "current"
        : "upcoming";
  const previewState: StepState =
    publishedCount > 0
      ? "current"
      : hasProperty && hasRooms
        ? "upcoming"
        : "upcoming";

  const storefrontHref =
    publicBasePath.length > 0
      ? publicBasePath
      : hostSlug
        ? `/hosts/${encodeURIComponent(hostSlug)}`
        : null;

  const firstPropertyId = data.properties[0]?.id;
  const roomsSetupHref =
    firstPropertyId && hasProperty
      ? `${deskHref("/rooms")}?addRoom=1&propertyId=${encodeURIComponent(firstPropertyId)}`
      : deskHref("/rooms");

  return (
    <section
      className="rounded-card border border-primary/20 bg-primary/5 px-5 py-5"
      aria-labelledby="host-onboarding-heading"
    >
      <p
        id="host-onboarding-heading"
        className="text-sm font-semibold text-ink"
      >
        Set up your bookable catalog
      </p>
      <p className="mt-1 text-sm text-muted">
        Guests book room types tied to physical units. Finish these steps before
        sharing your storefront or waiting on marketplace approval.
      </p>
      <ol className="mt-4 space-y-3">
        <StepRow
          state={propertyState}
          title="Create a property"
          description="Add the address, policies, and access rules guests see at checkout."
          action={
            propertyState !== "done" ? (
              <Link
                href={deskHref("/admin/properties")}
                className={buttonStyles({ size: "sm" })}
              >
                Add property
              </Link>
            ) : null
          }
        />
        <StepRow
          state={roomsState}
          title="Add rooms"
          description="Each room creates or links a bookable room type with nightly rates and capacity."
          action={
            roomsState === "current" ? (
              <Link
                href={roomsSetupHref}
                className={buttonStyles({ size: "sm" })}
              >
                Add first room
              </Link>
            ) : null
          }
        />
        <StepRow
          state={publicationState}
          title="Submit for marketplace review"
          description="From property settings, submit each catalog when the checklist is complete. Platform review is required before guests can book."
          action={
            publicationState === "current" ? (
              <Link
                href={deskHref("/admin/properties")}
                className={buttonStyles({ size: "sm" })}
              >
                Open properties
              </Link>
            ) : null
          }
        />
        <StepRow
          state={previewState}
          title="Preview your storefront"
          description="After approval, open your host site and run through a test booking."
          action={
            previewState === "current" && storefrontHref ? (
              <Link
                href={storefrontHref}
                className={buttonStyles({ variant: "secondary", size: "sm" })}
                target="_blank"
                rel="noopener noreferrer"
              >
                View storefront
              </Link>
            ) : null
          }
        />
      </ol>
    </section>
  );
}
