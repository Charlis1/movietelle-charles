"use client";

import { OperationsQueue } from "@/components/check-in/operations-queue";
import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { PageSkeleton } from "@/components/ui/skeleton";
import { StatCard, StatCardGroup } from "@/components/ui/stat-card";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import {
  ArrowRight,
  CircleCheck,
  ClipboardCheck,
  DoorOpen,
  Info,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";

export function CheckInPageView() {
  const { data, ready } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const deskHref = useHostDeskHref();

  const scoped = data.reservations.filter(
    (reservation) =>
      selectedPropertyId === "all" ||
      reservation.propertyId === selectedPropertyId,
  );
  const counts = {
    attention: scoped.filter((item) =>
      ["in_progress", "submitted", "under_review"].includes(
        item.operationalStatus,
      ),
    ).length,
    ready: scoped.filter(
      (item) => item.operationalStatus === "ready_for_arrival",
    ).length,
    inHouse: scoped.filter((item) => item.operationalStatus === "checked_in")
      .length,
    registered: scoped.filter((item) =>
      ["submitted", "under_review", "approved"].includes(
        item.registrationStatus,
      ),
    ).length,
  };

  if (!ready) {
    return <PageSkeleton />;
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Operations"
        title="Check-in desk"
        description="Review registrations, release manual access, and confirm arrivals. Registration and arrival are always separate steps."
        actions={
          <>
            <Link
              href="/check-in"
              className={buttonStyles({ size: "sm", className: "text-xs" })}
            >
              Guest portal <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link
              href={deskHref("/reservations")}
              className={buttonStyles({
                variant: "primary",
                size: "sm",
                className: "text-xs",
              })}
            >
              All reservations <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </>
        }
      />

      <StatCardGroup columns={4}>
        <StatCard
          compact
          label="Needs attention"
          value={counts.attention}
          icon={ClipboardCheck}
          tone="warning"
        />
        <StatCard
          compact
          label="Ready for arrival"
          value={counts.ready}
          icon={CircleCheck}
          tone="success"
        />
        <StatCard
          compact
          label="In house"
          value={counts.inHouse}
          icon={DoorOpen}
          tone="primary"
        />
        <StatCard
          compact
          label="Forms received"
          value={counts.registered}
          icon={ShieldCheck}
          tone="info"
        />
      </StatCardGroup>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Arrival queue</CardTitle>
            <p className="mt-1 text-xs text-muted">
              Use the status tabs or the status selector to focus the list.
            </p>
          </div>
          <Link
            href={deskHref("/calendar")}
            className="text-xs font-medium text-primary hover:underline"
          >
            Calendar view
          </Link>
        </CardHeader>
        <OperationsQueue />
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Staff action guide</CardTitle>
        </CardHeader>
        <CardBody className="grid gap-3 text-xs leading-5 text-muted sm:grid-cols-2">
          <div className="flex items-start gap-2.5">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/8 text-[10px] font-semibold text-primary">
              1
            </span>
            <p>
              <strong className="font-semibold text-ink">
                Review & approve.
              </strong>{" "}
              Checking the ID moves the booking to ready for arrival and
              releases manual access instructions.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/8 text-[10px] font-semibold text-primary">
              2
            </span>
            <p>
              <strong className="font-semibold text-ink">
                Confirm arrival.
              </strong>{" "}
              This is the actual check-in event. Submitting the guest form alone
              never checks in a guest.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-warning/15 text-[10px] font-semibold text-warning">
              3
            </span>
            <p>
              <strong className="font-semibold text-ink">
                Manual access only.
              </strong>{" "}
              There is no smart lock integration. Self check-in starts a booking
              lookup and never unlock a unit.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-warning/15 text-[10px] font-semibold text-warning">
              4
            </span>
            <p>
              <strong className="font-semibold text-ink">
                Server authority.
              </strong>{" "}
              Guest lookup and registration are backed by the API; staff
              authorize every access release.
            </p>
          </div>
          <p className="flex items-start gap-2 sm:col-span-2">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Arrival and departure records are written when staff confirm them,
            or when a guest completes the matching portal flow.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
