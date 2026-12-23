"use client";

import { OperationsQueue } from "@/components/check-in/operations-queue";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { ArrivalDeparturePanel } from "@/components/dashboard/arrival-departure-panel";
import { OccupancyChart } from "@/components/dashboard/occupancy-chart";
import { StaffOperations } from "@/components/dashboard/staff-operations";
import { HostListingStatusBanner } from "@/components/admin/host-listing-status-banner";
import { HostOnboardingBanner } from "@/components/dashboard/host-onboarding-banner";
import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { PageSkeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { useToday } from "@/hooks/use-today";
import { formatDate, manilaDateOf } from "@/lib/dates";
import { formatCurrency, formatPercent } from "@/lib/format";
import { isOccupiedOn } from "@/services/selectors";
import {
  ArrowRight,
  CalendarCheck,
  Clock3,
  DoorOpen,
  LogOut,
  TrendingUp,
  UserCheck,
} from "lucide-react";
import { StatCardGroup } from "@/components/ui/stat-card";
import Link from "next/link";
import { useMemo } from "react";

export function DashboardView() {
  const { data } = useAppData();
  const deskHref = useHostDeskHref();
  const { selectedPropertyId } = usePropertyFilter();
  const todayValue = useToday();
  const today = todayValue || "2000-01-01";
  const dateReady = todayValue.length > 0;

  const scoped = useMemo(() => {
    const reservations = data.reservations.filter(
      (reservation) =>
        selectedPropertyId === "all" ||
        reservation.propertyId === selectedPropertyId,
    );
    const ids = new Set(reservations.map((reservation) => reservation.id));
    return {
      reservations,
      rooms: data.rooms.filter(
        (room) =>
          selectedPropertyId === "all" ||
          room.propertyId === selectedPropertyId,
      ),
      payments: data.payments.filter((payment) =>
        ids.has(payment.reservationId),
      ),
      activities: data.activities,
    };
  }, [data, selectedPropertyId]);

  const activeReservations = scoped.reservations.filter(
    (item) => !["cancelled", "expired"].includes(item.operationalStatus),
  );
  const arrivals = activeReservations.filter((item) => item.checkIn === today);
  const departures = activeReservations.filter(
    (item) => item.checkOut === today,
  );
  const occupied = activeReservations.filter((item) =>
    isOccupiedOn(item, today),
  ).length;
  const occupancy = scoped.rooms.length
    ? Math.round((occupied / scoped.rooms.length) * 100)
    : 0;
  const month = today.slice(0, 7);
  const revenue = scoped.payments
    .filter(
      (payment) =>
        payment.status === "paid" &&
        manilaDateOf(payment.paidAt).startsWith(month),
    )
    .reduce((total, payment) => total + payment.amount, 0);
  const preRegistered = activeReservations.filter((item) =>
    ["submitted", "under_review", "approved"].includes(item.registrationStatus),
  ).length;
  const pending = activeReservations.filter((item) =>
    ["not_started", "in_progress"].includes(item.registrationStatus),
  ).length;
  const needsReview = activeReservations.filter(
    (item) => item.registrationStatus === "under_review",
  ).length;

  if (!dateReady) {
    return <PageSkeleton />;
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Overview"
        title="Operations overview"
        description={`A live view of arrivals, registrations, and room readiness for ${formatDate(today)}.`}
        actions={
          <Link
            href={deskHref("/admin/check-in")}
            className={buttonStyles({
              variant: "primary",
              size: "sm",
              className: "text-xs",
            })}
          >
            Open check-in queue <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        }
      />

      <HostListingStatusBanner />
      <HostOnboardingBanner />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Today's arrivals"
          value={arrivals.length}
          hint="Expected check-ins"
          icon={DoorOpen}
          tone="primary"
        />
        <StatCard
          label="Today's departures"
          value={departures.length}
          hint="Expected check-outs"
          icon={LogOut}
          tone="warning"
        />
        <StatCard
          label="Total occupancy"
          value={formatPercent(occupancy)}
          hint={`${occupied} of ${scoped.rooms.length} rooms occupied`}
          icon={TrendingUp}
          tone="success"
        />
        <StatCard
          label="Revenue this month"
          value={formatCurrency(revenue)}
          hint="Collected payments"
          icon={CalendarCheck}
          tone="primary"
        />
      </div>

      <StatCardGroup columns={3}>
        <StatCard
          compact
          label="Pre-registered guests"
          value={preRegistered}
          icon={UserCheck}
          tone="primary"
        />
        <StatCard
          compact
          label="Pending registrations"
          value={pending}
          icon={Clock3}
          tone="warning"
        />
        <StatCard
          compact
          label="Requiring review"
          value={needsReview}
          icon={CalendarCheck}
          tone="danger"
        />
      </StatCardGroup>

      <div className="grid min-w-0 gap-4 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <CardBody className="min-w-0">
            <OccupancyChart />
          </CardBody>
        </Card>
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Arrivals & departures</CardTitle>
          </CardHeader>
          <CardBody className="min-w-0">
            <ArrivalDeparturePanel />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Check-in operations queue</CardTitle>
            <p className="mt-1 text-xs text-muted">
              Registration progress and arrival status are tracked separately.
            </p>
          </div>
          <Link
            href={deskHref("/admin/check-in")}
            className="text-xs font-medium text-primary hover:underline"
          >
            View all
          </Link>
        </CardHeader>
        <OperationsQueue compact />
      </Card>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="min-w-0">
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardBody className="min-w-0">
            <ActivityFeed activities={data.activities} />
          </CardBody>
        </Card>
        <Card className="min-w-0">
          <CardHeader className="min-w-0">
            <CardTitle>Room & staff readiness</CardTitle>
          </CardHeader>
          <CardBody className="min-w-0">
            <StaffOperations />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
