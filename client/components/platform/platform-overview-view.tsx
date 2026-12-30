"use client";

import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { EmptyState, ListErrorState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton, TableRowsSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import {
  fetchPlatformOverview,
  fetchPlatformSession,
  reviewMarketplaceListing,
  type PlatformHostDirectoryItem,
} from "@/controllers/platform-controller";
import { userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import { cn } from "@/lib/cn";
import { formatCurrency } from "@/lib/format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ShieldAlert,
  ShieldOff,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

type StatusFilter = "all" | "approved" | "pending" | "rejected";

const STATUS_BADGE: Record<
  PlatformHostDirectoryItem["listingStatus"],
  { label: string; tone: BadgeTone }
> = {
  approved: { label: "Live", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  rejected: { label: "Unlisted", tone: "danger" },
};

export function PlatformOverviewView() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [confirmUnlist, setConfirmUnlist] =
    useState<PlatformHostDirectoryItem | null>(null);

  const sessionQuery = useQuery({
    queryKey: ["platform-session", userId],
    queryFn: fetchPlatformSession,
    enabled: Boolean(userId),
  });

  const overviewQuery = useQuery({
    queryKey: ["platform-overview", userId],
    queryFn: fetchPlatformOverview,
    enabled: sessionQuery.data?.platformAdmin === true,
  });

  const statusMutation = useMutation({
    mutationFn: async (input: {
      host: PlatformHostDirectoryItem;
      nextStatus: "approved" | "rejected";
      note?: string;
    }) => {
      await reviewMarketplaceListing(input.host.organizationId, {
        listingStatus: input.nextStatus,
        listingReviewNote: input.note,
      });
      return input;
    },
    onSuccess: async ({ host, nextStatus }) => {
      setConfirmUnlist(null);
      await queryClient.invalidateQueries({ queryKey: ["platform-overview"] });
      await queryClient.invalidateQueries({ queryKey: ["platform-listings"] });
      toast.success(
        nextStatus === "approved"
          ? `${host.name} is now live on the marketplace`
          : `${host.name} has been unlisted`,
      );
    },
    onError: (error) => {
      toast.error("Could not update host status", {
        description: userFacingError(error, "Try again."),
      });
    },
  });

  const filteredHosts = useMemo(() => {
    const hosts = overviewQuery.data?.hosts ?? [];
    const term = search.trim().toLowerCase();
    return hosts.filter((host) => {
      if (statusFilter !== "all" && host.listingStatus !== statusFilter) {
        return false;
      }
      if (!term) {
        return true;
      }
      return (
        host.name.toLowerCase().includes(term) ||
        host.slug.toLowerCase().includes(term) ||
        host.tagline.toLowerCase().includes(term)
      );
    });
  }, [overviewQuery.data?.hosts, search, statusFilter]);

  if (sessionQuery.isPending) {
    return (
      <div
        className="flex flex-1 flex-col bg-canvas"
        aria-busy="true"
        aria-label="Loading platform overview"
      >
        <PageHeader
          variant="full-bleed"
          eyebrow="Platform"
          title="Marketplace overview"
        />
        <TableRowsSkeleton rows={5} />
      </div>
    );
  }

  if (!sessionQuery.data?.platformAdmin) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <EmptyState
          icon={<ShieldAlert className="size-5" aria-hidden />}
          title="Platform admin access required"
          description="Your account is not listed in PLATFORM_ADMIN_USER_IDS."
          action={
            <Link
              href="/admin/dashboard"
              className={buttonStyles({ variant: "primary", size: "sm" })}
            >
              Return to workspace
            </Link>
          }
        />
      </div>
    );
  }

  if (overviewQuery.isPending) {
    return (
      <div
        className="flex flex-1 flex-col bg-surface"
        aria-busy="true"
        aria-label="Loading platform overview"
      >
        <section className="border-b border-line bg-canvas px-6 py-6 sm:px-8">
          <p className="font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
            Marketplace operations
          </p>
          <div className="mt-1.5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-heading text-2xl font-normal text-ink sm:text-3xl">
                Platform overview
              </h1>
              <p className="mt-1 text-sm text-muted">
                Monitor marketplace health, booking volume, and host
                organizations.
              </p>
            </div>
            <Link
              href="/platform/listings"
              className={buttonStyles({ variant: "primary", size: "sm" })}
            >
              Review queue
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </section>
        <dl className="grid grid-cols-1 border-b border-line sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Active hosts", value: "12", sub: "of 15 registered" },
            { label: "Live properties", value: "28", sub: "84 total rooms" },
            {
              label: "Pending reviews",
              value: "3",
              sub: "1 hosts · 2 properties",
            },
            {
              label: "Total bookings",
              value: "142",
              sub: "Active & completed stays",
            },
            {
              label: "Platform GMV",
              value: "₱482,000",
              sub: "Collected across all hosts",
            },
          ].map((metric, index) => (
            <div
              key={metric.label}
              className={cn(
                "px-6 py-5",
                index < 4 && "border-b border-line lg:border-b-0",
                index % 2 === 0 && index < 4 && "sm:border-r",
                index < 4 && "lg:border-r",
              )}
            >
              <dt className="text-xs text-muted">{metric.label}</dt>
              <dd className="mt-1.5 font-heading text-3xl tabular-nums text-ink">
                <Skeleton>{metric.value}</Skeleton>
              </dd>
              <p className="mt-1 text-xs text-muted">
                {index >= 3 ? metric.sub : <Skeleton>{metric.sub}</Skeleton>}
              </p>
            </div>
          ))}
        </dl>
        <section className="flex flex-1 flex-col px-6 py-6 sm:px-8">
          <div className="mb-4">
            <h2 className="font-heading text-xl font-normal text-ink">
              Hosts directory
            </h2>
            <p className="text-xs text-muted">
              Suspend or restore host organizations on the public marketplace.
            </p>
          </div>
          <TableRowsSkeleton rows={5} className="px-0 sm:px-0" />
        </section>
      </div>
    );
  }

  if (overviewQuery.isError) {
    return (
      <div className="p-6 sm:p-8">
        <ListErrorState
          title="Unable to load platform overview"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
        />
      </div>
    );
  }

  const { metrics } = overviewQuery.data;
  const totalPendingReviews = metrics.pendingHosts + metrics.pendingProperties;

  return (
    <div className="flex flex-1 flex-col bg-surface">
      <section className="border-b border-line bg-canvas px-6 py-6 sm:px-8">
        <p className="font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
          Marketplace operations
        </p>
        <div className="mt-1.5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-heading text-2xl font-normal text-ink sm:text-3xl">
              Platform overview
            </h1>
            <p className="mt-1 text-sm text-muted">
              Monitor marketplace health, booking volume, and host
              organizations.
            </p>
          </div>
          <Link
            href="/admin/platform/listings"
            className={buttonStyles({ variant: "primary", size: "sm" })}
          >
            Review queue
            {totalPendingReviews > 0 ? ` (${totalPendingReviews})` : ""}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </section>

      <dl className="grid grid-cols-1 border-b border-line sm:grid-cols-2 lg:grid-cols-5">
        <div className="border-b border-line px-6 py-5 sm:border-r lg:border-b-0">
          <dt className="text-xs text-muted">Active hosts</dt>
          <dd className="mt-1.5 font-heading text-3xl tabular-nums text-ink">
            {metrics.approvedHosts}
          </dd>
          <p className="mt-1 text-xs text-muted">
            of {metrics.totalHosts} registered
          </p>
        </div>
        <div className="border-b border-line px-6 py-5 lg:border-r lg:border-b-0">
          <dt className="text-xs text-muted">Live properties</dt>
          <dd className="mt-1.5 font-heading text-3xl tabular-nums text-ink">
            {metrics.liveProperties}
          </dd>
          <p className="mt-1 text-xs text-muted">
            {metrics.totalRooms} total{" "}
            {metrics.totalRooms === 1 ? "room" : "rooms"}
          </p>
        </div>
        <div className="border-b border-line px-6 py-5 sm:border-r lg:border-b-0">
          <dt className="text-xs text-muted">Pending reviews</dt>
          <dd className="mt-1.5 font-heading text-3xl tabular-nums text-ink">
            {totalPendingReviews}
          </dd>
          <p className="mt-1 text-xs text-muted">
            {metrics.pendingHosts} hosts · {metrics.pendingProperties}{" "}
            properties
          </p>
        </div>
        <div className="border-b border-line px-6 py-5 lg:border-r lg:border-b-0">
          <dt className="text-xs text-muted">Total bookings</dt>
          <dd className="mt-1.5 font-heading text-3xl tabular-nums text-ink">
            {metrics.totalReservations}
          </dd>
          <p className="mt-1 text-xs text-muted">Active & completed stays</p>
        </div>
        <div className="px-6 py-5">
          <dt className="text-xs text-muted">Platform GMV</dt>
          <dd className="mt-1.5 font-heading text-2xl tabular-nums text-ink sm:text-3xl">
            {formatCurrency(metrics.totalRevenue)}
          </dd>
          <p className="mt-1 text-xs text-muted">Collected across all hosts</p>
        </div>
      </dl>

      {totalPendingReviews > 0 ? (
        <div className="border-b border-line bg-canvas/50 px-6 py-4 sm:px-8">
          <Alert
            tone="warning"
            title={`${totalPendingReviews} ${totalPendingReviews === 1 ? "submission needs" : "submissions need"} review`}
            action={
              <Link
                href="/admin/platform/listings"
                className={buttonStyles({ variant: "outline", size: "sm" })}
              >
                Open review queue
              </Link>
            }
          >
            {metrics.pendingHosts} host{" "}
            {metrics.pendingHosts === 1 ? "application" : "applications"} and{" "}
            {metrics.pendingProperties} property{" "}
            {metrics.pendingProperties === 1 ? "listing" : "listings"} are
            waiting for platform approval.
          </Alert>
        </div>
      ) : null}

      <section className="flex flex-1 flex-col px-6 py-6 sm:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-xl font-normal text-ink">
              Hosts directory
            </h2>
            <p className="text-xs text-muted">
              Suspend or restore host organizations on the public marketplace.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Filter hosts by status"
              className="flex rounded-control border border-line bg-canvas p-0.5"
            >
              {(
                [
                  { id: "all", label: "All" },
                  { id: "approved", label: "Live" },
                  { id: "pending", label: "Pending" },
                  { id: "rejected", label: "Unlisted" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={cn(
                    "rounded-control px-2.5 py-1 text-xs transition-colors",
                    statusFilter === tab.id
                      ? "bg-surface font-medium text-ink"
                      : "text-muted hover:text-ink",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <SearchInput
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search hosts…"
              className="w-full sm:w-56"
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-control border border-line">
          {filteredHosts.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={<Building2 className="size-5" aria-hidden />}
                title="No matching hosts"
                description="Try adjusting your search or status filter."
              />
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-canvas text-[11px] font-medium tracking-wide text-muted uppercase">
                  <th className="px-4 py-3">Host</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Properties</th>
                  <th className="px-4 py-3 text-right">Bookings</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-surface">
                {filteredHosts.map((host) => {
                  const badge = STATUS_BADGE[host.listingStatus];
                  const isBusy =
                    statusMutation.isPending &&
                    statusMutation.variables?.host.organizationId ===
                      host.organizationId;
                  return (
                    <tr
                      key={host.organizationId}
                      className="transition-colors hover:bg-canvas/40"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{host.name}</p>
                        <p className="font-mono text-xs text-muted">
                          @{host.slug}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="flat" tone={badge.tone}>
                          {badge.label}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink">
                        {host.livePropertyCount}/{host.propertyCount}
                        <span className="ml-1 text-xs text-muted">
                          ({host.roomCount} rm)
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink">
                        {host.reservationCount}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink">
                        {formatCurrency(host.collectedRevenue)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {host.listingStatus === "approved" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              loading={isBusy}
                              onClick={() => setConfirmUnlist(host)}
                              className="text-xs text-danger hover:text-danger"
                            >
                              <ShieldOff className="size-3.5" aria-hidden />
                              Unlist
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              loading={isBusy}
                              onClick={() =>
                                statusMutation.mutate({
                                  host,
                                  nextStatus: "approved",
                                })
                              }
                              className="text-xs"
                            >
                              <CheckCircle2 className="size-3.5" aria-hidden />
                              Approve
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <ConfirmationDialog
        open={Boolean(confirmUnlist)}
        onClose={() => setConfirmUnlist(null)}
        title={`Unlist ${confirmUnlist?.name ?? "host"}?`}
        description="This immediately hides the host and its properties from the public marketplace while preserving all existing reservations and payment records."
        confirmLabel="Unlist host"
        tone="danger"
        loading={statusMutation.isPending}
        onConfirm={() => {
          if (!confirmUnlist) {
            return;
          }
          statusMutation.mutate({
            host: confirmUnlist,
            nextStatus: "rejected",
            note: "Unlisted by platform admin.",
          });
        }}
      />
    </div>
  );
}
