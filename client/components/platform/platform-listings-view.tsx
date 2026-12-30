"use client";

import { FilterToolbar } from "@/components/admin/filter-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { DetailList, DetailRow } from "@/components/ui/detail-list";
import { Drawer } from "@/components/ui/drawer";
import { DataEmptyState, ListErrorState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, SearchInput } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton, TableRowsSkeleton } from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth/client";
import { usePagination } from "@/hooks/use-pagination";
import { userFacingError } from "@/lib/api-error";
import { cn } from "@/lib/cn";
import { formatDate, manilaDateOf } from "@/lib/dates";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Search, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import {
  fetchPlatformSession,
  listMarketplaceListingReviews,
  listMarketplacePropertyListingReviews,
  reviewMarketplaceListing,
  reviewMarketplacePropertyListing,
  type MarketplaceListingReview,
  type MarketplacePropertyListingReview,
} from "@/controllers/platform-controller";

type ListingTab = "pending" | "approved" | "rejected";
type ReviewScope = "hosts" | "properties";

const statusTabs = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

function formatSubmittedAt(value: string | null | undefined): string {
  if (!value) {
    return "—";
  }
  const isoDate = manilaDateOf(value);
  return isoDate ? formatDate(isoDate) : "—";
}

export function PlatformListingsView() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<ListingTab>("pending");
  const [scope, setScope] = useState<ReviewScope>("properties");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeReview, setActiveReview] = useState<{
    id: string;
    listingStatus: ListingTab;
  } | null>(null);

  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;

  const sessionQuery = useQuery({
    queryKey: ["platform-session", userId],
    queryFn: fetchPlatformSession,
    enabled: Boolean(userId),
  });
  const hostListingsQuery = useQuery({
    queryKey: ["platform-listings", "hosts", tab],
    queryFn: () => listMarketplaceListingReviews(tab),
    enabled: sessionQuery.data?.platformAdmin === true && scope === "hosts",
  });
  const propertyListingsQuery = useQuery({
    queryKey: ["platform-listings", "properties", tab],
    queryFn: () => listMarketplacePropertyListingReviews(tab),
    enabled:
      sessionQuery.data?.platformAdmin === true && scope === "properties",
  });
  const listingsQuery =
    scope === "hosts" ? hostListingsQuery : propertyListingsQuery;
  const [notes, setNotes] = useState<Record<string, string>>({});

  const reviewMutation = useMutation({
    mutationFn: async (input: {
      id: string;
      scope: ReviewScope;
      listingStatus: ListingTab;
      label: string;
    }) => {
      if (input.scope === "hosts") {
        await reviewMarketplaceListing(input.id, {
          listingStatus: input.listingStatus,
          listingReviewNote: notes[input.id] ?? "",
        });
        return;
      }
      await reviewMarketplacePropertyListing(input.id, {
        listingStatus: input.listingStatus,
        listingReviewNote: notes[input.id] ?? "",
      });
    },
    onMutate: (variables) => {
      setActiveReview({
        id: variables.id,
        listingStatus: variables.listingStatus,
      });
    },
    onSuccess: async (_data, variables) => {
      setNotes((current) => {
        if (!(variables.id in current)) {
          return current;
        }
        const next = { ...current };
        delete next[variables.id];
        return next;
      });
      setSelectedId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["platform-listings"] }),
        queryClient.invalidateQueries({ queryKey: ["property-publication"] }),
        queryClient.invalidateQueries({ queryKey: ["host-listing-summary"] }),
      ]);
      const actionLabel =
        variables.listingStatus === "approved"
          ? "approved"
          : variables.listingStatus === "pending"
            ? "moved back to review"
            : "suspended / rejected";
      toast.success(
        `${variables.scope === "hosts" ? "Host workspace" : "Property"} ${actionLabel}`,
        {
          description: `${variables.label} moved to the ${variables.listingStatus} tab.`,
        },
      );
    },
    onError: (error, variables) => {
      const action =
        variables.listingStatus === "approved"
          ? "approve"
          : variables.listingStatus === "pending"
            ? "move to review"
            : "suspend or reject";
      toast.error(`Could not ${action} listing`, {
        description: userFacingError(error, "Please try again."),
      });
    },
    onSettled: () => {
      setActiveReview(null);
    },
  });

  const filteredProperties = useMemo(() => {
    const rows = propertyListingsQuery.data ?? [];
    const term = query.trim().toLowerCase();
    if (!term) {
      return rows;
    }
    return rows.filter((listing) =>
      [
        listing.propertyName,
        listing.hostName,
        listing.hostSlug,
        listing.city,
        listing.listingReviewNote ?? "",
      ].some((value) => value.toLowerCase().includes(term)),
    );
  }, [propertyListingsQuery.data, query]);

  const filteredHosts = useMemo(() => {
    const rows = hostListingsQuery.data ?? [];
    const term = query.trim().toLowerCase();
    if (!term) {
      return rows;
    }
    return rows.filter((listing) =>
      [listing.name, listing.slug, listing.tagline ?? ""].some((value) =>
        value.toLowerCase().includes(term),
      ),
    );
  }, [hostListingsQuery.data, query]);

  const propertyPagination = usePagination(filteredProperties, {
    resetKey: `properties|${tab}|${query}`,
  });
  const hostPagination = usePagination(filteredHosts, {
    resetKey: `hosts|${tab}|${query}`,
  });

  const selectedProperty = useMemo(
    () =>
      scope === "properties" && selectedId
        ? (propertyListingsQuery.data ?? []).find(
            (item) => item.propertyId === selectedId,
          )
        : undefined,
    [propertyListingsQuery.data, scope, selectedId],
  );
  const selectedHost = useMemo(
    () =>
      scope === "hosts" && selectedId
        ? (hostListingsQuery.data ?? []).find(
            (item) => item.organizationId === selectedId,
          )
        : undefined,
    [hostListingsQuery.data, scope, selectedId],
  );

  if (sessionQuery.isPending) {
    return (
      <div
        className="flex flex-1 flex-col bg-canvas"
        aria-busy="true"
        aria-label="Loading marketplace listing reviews"
      >
        <PageHeader
          variant="full-bleed"
          eyebrow="Platform"
          title="Marketplace listing reviews"
        />
        <TableRowsSkeleton />
      </div>
    );
  }

  if (!sessionQuery.data?.platformAdmin) {
    return (
      <div className="flex flex-1 flex-col bg-canvas">
        <PageHeader
          variant="full-bleed"
          eyebrow="Platform"
          title="Marketplace listing reviews"
        />
        <div className="border-b border-line bg-surface px-6 py-8 text-sm text-muted sm:px-7">
          Platform administrator access is required. Set{" "}
          <code className="font-mono text-xs text-ink">
            PLATFORM_ADMIN_USER_IDS
          </code>{" "}
          on the API for your Neon Auth user id.
        </div>
      </div>
    );
  }

  const activeRowsCount =
    scope === "properties" ? filteredProperties.length : filteredHosts.length;

  return (
    <div className="flex flex-1 flex-col bg-canvas">
      <PageHeader
        variant="full-bleed"
        eyebrow="Platform"
        title="Marketplace listing reviews"
      />

      <section
        aria-label="Review queue switcher and search"
        className="flex flex-col justify-between gap-2 border-b border-line bg-surface px-6 py-2.5 sm:px-7 lg:flex-row lg:items-center"
      >
        <fieldset
          aria-label="Review queue type"
          className="inline-flex self-start divide-x divide-line overflow-hidden rounded-control border border-line"
        >
          {(
            [
              ["properties", "Properties"],
              ["hosts", "Host workspaces"],
            ] as const
          ).map(([value, label]) => {
            const active = scope === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setScope(value);
                  setSelectedId(null);
                }}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center px-3.5 text-xs whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45",
                  active
                    ? "bg-canvas font-medium text-ink"
                    : "bg-surface text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            );
          })}
        </fieldset>

        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search properties, hosts…"
          aria-label="Search properties or hosts"
          className="w-full lg:w-72"
          inputClassName="h-8 pl-8 text-base sm:text-xs"
        />
      </section>

      <FilterToolbar
        tabListLabel="Moderation status"
        value={tab}
        onChange={(next) => {
          setTab(next as ListingTab);
          setSelectedId(null);
        }}
        tabs={statusTabs}
      />

      {listingsQuery.isPending ? (
        <div className="divide-y divide-line border-b border-line bg-surface">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-4 px-6 py-4 sm:px-7"
            >
              <Skeleton className="h-4 w-48 rounded-control" />
              <Skeleton className="h-4 w-32 rounded-control" />
              <Skeleton className="h-4 w-16 rounded-control" />
            </div>
          ))}
        </div>
      ) : listingsQuery.isError ? (
        <div className="border-b border-line bg-surface px-6 py-8 sm:px-7">
          <ListErrorState
            title="Unable to load listings"
            error={listingsQuery.error}
            onRetry={() => void listingsQuery.refetch()}
          />
        </div>
      ) : activeRowsCount > 0 ? (
        scope === "properties" ? (
          <>
            <Table variant="full-bleed" className="min-w-[820px]">
              <Thead>
                <tr>
                  <Th>Property</Th>
                  <Th>Host workspace</Th>
                  <Th>Submitted</Th>
                  <Th>Moderation note</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </Thead>
              <Tbody>
                {propertyPagination.items.map((listing) => {
                  const propertyName = listing.propertyName?.trim() ?? "";
                  const propertyMeta = [
                    listing.city?.trim(),
                    `${listing.inventory.roomTypeCount} room types`,
                    `${listing.inventory.roomCount} rooms`,
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  const hostName = listing.hostName?.trim() ?? "";
                  const hostSlug = listing.hostSlug?.trim() ?? "";
                  const noteText = listing.listingReviewNote?.trim() ?? "";
                  const hasIssues = !listing.readiness.ready;

                  return (
                    <Tr key={listing.propertyId}>
                      <Td>
                        <p
                          title={propertyName || undefined}
                          className="max-w-[260px] truncate text-[13px] font-medium text-ink"
                        >
                          {propertyName || "—"}
                        </p>
                        <p
                          title={propertyMeta || undefined}
                          className="mt-0.5 max-w-[260px] truncate text-[11px] text-muted tabular-nums"
                        >
                          {propertyMeta || "—"}
                        </p>
                      </Td>
                      <Td>
                        <p
                          title={hostName || undefined}
                          className="max-w-[240px] truncate text-[13px] text-ink"
                        >
                          {hostName || "—"}
                        </p>
                        <p
                          title={hostSlug ? `@${hostSlug}` : undefined}
                          className="mt-0.5 max-w-[240px] truncate font-mono text-[11px] text-muted"
                        >
                          {hostSlug ? `@${hostSlug}` : "—"}
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap text-[13px] text-muted tabular-nums">
                        {formatSubmittedAt(listing.submittedAt)}
                      </Td>
                      <Td>
                        {noteText ? (
                          <p
                            title={noteText}
                            className="max-w-[260px] truncate text-[13px] text-ink"
                          >
                            {noteText}
                          </p>
                        ) : hasIssues ? (
                          <p
                            title={listing.readiness.issues.join(" · ")}
                            className="max-w-[260px] truncate text-[13px] text-warning tabular-nums"
                          >
                            {listing.readiness.issues.length} readiness{" "}
                            {listing.readiness.issues.length === 1
                              ? "issue"
                              : "issues"}
                          </p>
                        ) : (
                          <span className="text-[13px] text-muted">—</span>
                        )}
                      </Td>
                      <Td className="text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedId(listing.propertyId)}
                          className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
                        >
                          Inspect
                          <ChevronRight className="size-3.5" aria-hidden />
                        </button>
                      </Td>
                    </Tr>
                  );
                })}
              </Tbody>
            </Table>
            <Pagination
              variant="full-bleed"
              page={propertyPagination.page}
              totalPages={propertyPagination.totalPages}
              totalItems={propertyPagination.totalItems}
              pageSize={propertyPagination.pageSize}
              rangeStart={propertyPagination.rangeStart}
              rangeEnd={propertyPagination.rangeEnd}
              onPageChange={propertyPagination.setPage}
              onPageSizeChange={propertyPagination.setPageSize}
              label="Property listing reviews pagination"
            />
          </>
        ) : (
          <>
            <Table variant="full-bleed" className="min-w-[820px]">
              <Thead>
                <tr>
                  <Th>Host workspace</Th>
                  <Th>Tagline</Th>
                  <Th>Submitted</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </Thead>
              <Tbody>
                {hostPagination.items.map((listing) => {
                  const hostName = listing.name?.trim() ?? "";
                  const hostSlug = listing.slug?.trim() ?? "";
                  const tagline = listing.tagline?.trim() ?? "";

                  return (
                    <Tr key={listing.organizationId}>
                      <Td>
                        <p
                          title={hostName || undefined}
                          className="max-w-[260px] truncate text-[13px] font-medium text-ink"
                        >
                          {hostName || "—"}
                        </p>
                        <p
                          title={hostSlug ? `@${hostSlug}` : undefined}
                          className="mt-0.5 max-w-[260px] truncate font-mono text-[11px] text-muted"
                        >
                          {hostSlug ? `@${hostSlug}` : "—"}
                        </p>
                      </Td>
                      <Td>
                        <p
                          title={tagline || undefined}
                          className="max-w-[280px] truncate text-[13px] text-muted"
                        >
                          {tagline || "—"}
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap text-[13px] text-muted tabular-nums">
                        {formatSubmittedAt(listing.submittedAt)}
                      </Td>
                      <Td className="whitespace-nowrap">
                        <StatusBadge
                          status={listing.listingStatus}
                          variant="flat"
                        />
                      </Td>
                      <Td className="text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedId(listing.organizationId)}
                          className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
                        >
                          Inspect
                          <ChevronRight className="size-3.5" aria-hidden />
                        </button>
                      </Td>
                    </Tr>
                  );
                })}
              </Tbody>
            </Table>
            <Pagination
              variant="full-bleed"
              page={hostPagination.page}
              totalPages={hostPagination.totalPages}
              totalItems={hostPagination.totalItems}
              pageSize={hostPagination.pageSize}
              rangeStart={hostPagination.rangeStart}
              rangeEnd={hostPagination.rangeEnd}
              onPageChange={hostPagination.setPage}
              onPageSizeChange={hostPagination.setPageSize}
              label="Host listing reviews pagination"
            />
          </>
        )
      ) : (
        <div className="border-b border-line bg-surface px-6 py-10 sm:px-7">
          <DataEmptyState
            hasFilters={Boolean(query.trim())}
            onResetFilters={() => setQuery("")}
            emptyIcon={<ShieldCheck className="size-4" aria-hidden />}
            emptyTitle={`No ${tab} ${scope === "hosts" ? "host" : "property"} listings`}
            emptyDescription="Submitted listings awaiting moderation or completed reviews will appear here."
            filteredIcon={<Search className="size-4" aria-hidden />}
            filteredTitle="No matching listings"
            filteredDescription="Try a different property, host name, or slug."
          />
        </div>
      )}

      {selectedProperty ? (
        <PropertyReviewDrawer
          listing={selectedProperty}
          note={notes[selectedProperty.propertyId] ?? ""}
          onNoteChange={(value) =>
            setNotes((current) => ({
              ...current,
              [selectedProperty.propertyId]: value,
            }))
          }
          pending={reviewMutation.isPending}
          activeAction={
            activeReview?.id === selectedProperty.propertyId
              ? activeReview.listingStatus
              : null
          }
          currentTab={tab}
          onApprove={() =>
            reviewMutation.mutate({
              id: selectedProperty.propertyId,
              scope: "properties",
              listingStatus: "approved",
              label: selectedProperty.propertyName,
            })
          }
          onMoveToPending={() =>
            reviewMutation.mutate({
              id: selectedProperty.propertyId,
              scope: "properties",
              listingStatus: "pending",
              label: selectedProperty.propertyName,
            })
          }
          onReject={() =>
            reviewMutation.mutate({
              id: selectedProperty.propertyId,
              scope: "properties",
              listingStatus: "rejected",
              label: selectedProperty.propertyName,
            })
          }
          onClose={() => setSelectedId(null)}
        />
      ) : null}

      {selectedHost ? (
        <HostReviewDrawer
          listing={selectedHost}
          note={notes[selectedHost.organizationId] ?? ""}
          onNoteChange={(value) =>
            setNotes((current) => ({
              ...current,
              [selectedHost.organizationId]: value,
            }))
          }
          pending={reviewMutation.isPending}
          activeAction={
            activeReview?.id === selectedHost.organizationId
              ? activeReview.listingStatus
              : null
          }
          currentTab={tab}
          onApprove={() =>
            reviewMutation.mutate({
              id: selectedHost.organizationId,
              scope: "hosts",
              listingStatus: "approved",
              label: selectedHost.name,
            })
          }
          onMoveToPending={() =>
            reviewMutation.mutate({
              id: selectedHost.organizationId,
              scope: "hosts",
              listingStatus: "pending",
              label: selectedHost.name,
            })
          }
          onReject={() =>
            reviewMutation.mutate({
              id: selectedHost.organizationId,
              scope: "hosts",
              listingStatus: "rejected",
              label: selectedHost.name,
            })
          }
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </div>
  );
}

function PropertyReviewDrawer({
  listing,
  note,
  onNoteChange,
  pending,
  activeAction,
  currentTab,
  onApprove,
  onMoveToPending,
  onReject,
  onClose,
}: {
  listing: MarketplacePropertyListingReview;
  note: string;
  onNoteChange: (value: string) => void;
  pending: boolean;
  activeAction: ListingTab | null;
  currentTab: ListingTab;
  onApprove: () => void;
  onMoveToPending: () => void;
  onReject: () => void;
  onClose: () => void;
}) {
  const [confirmReject, setConfirmReject] = useState(false);

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={listing.propertyName}
        titleClassName="font-heading text-xl font-normal"
        titleBadge={
          <StatusBadge status={listing.listingStatus} variant="flat" />
        }
        description={`${listing.hostName} · @${listing.hostSlug}`}
        footerClassName="justify-end"
        footer={
          <>
            {currentTab !== "pending" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={activeAction === "pending"}
                disabled={pending}
                onClick={onMoveToPending}
              >
                Move to review
              </Button>
            ) : null}
            {currentTab !== "rejected" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-danger hover:bg-danger/8 hover:text-danger"
                loading={activeAction === "rejected"}
                disabled={pending}
                onClick={() => setConfirmReject(true)}
              >
                {currentTab === "approved" ? "Suspend / unpublish" : "Reject"}
              </Button>
            ) : null}
            {currentTab !== "approved" ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={activeAction === "approved"}
                disabled={pending}
                onClick={onApprove}
              >
                Approve property
              </Button>
            ) : null}
          </>
        }
      >
        <div className="space-y-5">
          <section>
            <h3 className="mb-2 font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Listing details
            </h3>
            <div className="rounded-control border border-line bg-canvas/40 p-4">
              <DetailList>
                <DetailRow label="Property" value={listing.propertyName} />
                <DetailRow
                  label="Host workspace"
                  value={`${listing.hostName} (@${listing.hostSlug})`}
                />
                <DetailRow label="City" value={listing.city || "—"} />
                <DetailRow
                  label="Inventory"
                  value={`${listing.inventory.roomTypeCount} room types · ${listing.inventory.roomCount} rooms`}
                />
                <DetailRow
                  label="Submitted"
                  value={formatSubmittedAt(listing.submittedAt)}
                />
              </DetailList>
            </div>
          </section>

          {!listing.readiness.ready ? (
            <section className="rounded-control border border-dashed border-line bg-canvas/40 p-4">
              <p className="mb-2 font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                Readiness issues
              </p>
              <ul className="list-inside list-disc space-y-1 text-xs text-muted">
                {listing.readiness.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </section>
          ) : null}

          <Field
            label="Moderation note (shown on reject/suspend)"
            htmlFor={`property-note-${listing.propertyId}`}
          >
            <Input
              id={`property-note-${listing.propertyId}`}
              value={note}
              onChange={(event) => onNoteChange(event.target.value)}
              placeholder="Optional feedback for the host"
            />
          </Field>
        </div>
      </Drawer>
      <ConfirmationDialog
        open={confirmReject}
        onClose={() => {
          if (!pending) setConfirmReject(false);
        }}
        onConfirm={() => {
          setConfirmReject(false);
          onReject();
        }}
        title={
          currentTab === "approved"
            ? "Suspend property listing?"
            : "Reject property listing?"
        }
        description={
          currentTab === "approved"
            ? `Unpublish "${listing.propertyName}" from the public marketplace? The host will see your note if provided.`
            : `Reject "${listing.propertyName}"? The host will be notified${note.trim() ? " with your review note" : ""}.`
        }
        confirmLabel={
          currentTab === "approved" ? "Suspend property" : "Reject property"
        }
        tone="danger"
        loading={pending && activeAction === "rejected"}
      />
    </>
  );
}

function HostReviewDrawer({
  listing,
  note,
  onNoteChange,
  pending,
  activeAction,
  currentTab,
  onApprove,
  onMoveToPending,
  onReject,
  onClose,
}: {
  listing: MarketplaceListingReview;
  note: string;
  onNoteChange: (value: string) => void;
  pending: boolean;
  activeAction: ListingTab | null;
  currentTab: ListingTab;
  onApprove: () => void;
  onMoveToPending: () => void;
  onReject: () => void;
  onClose: () => void;
}) {
  const [confirmReject, setConfirmReject] = useState(false);

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={listing.name}
        titleClassName="font-heading text-xl font-normal"
        titleBadge={
          <StatusBadge status={listing.listingStatus} variant="flat" />
        }
        description={`@${listing.slug}`}
        footerClassName="justify-end"
        footer={
          <>
            {currentTab !== "pending" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={activeAction === "pending"}
                disabled={pending}
                onClick={onMoveToPending}
              >
                Move to review
              </Button>
            ) : null}
            {currentTab !== "rejected" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-danger hover:bg-danger/8 hover:text-danger"
                loading={activeAction === "rejected"}
                disabled={pending}
                onClick={() => setConfirmReject(true)}
              >
                {currentTab === "approved" ? "Suspend / unpublish" : "Reject"}
              </Button>
            ) : null}
            {currentTab !== "approved" ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={activeAction === "approved"}
                disabled={pending}
                onClick={onApprove}
              >
                Approve listing
              </Button>
            ) : null}
          </>
        }
      >
        <div className="space-y-5">
          <section>
            <h3 className="mb-2 font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Host workspace details
            </h3>
            <div className="rounded-control border border-line bg-canvas/40 p-4">
              <DetailList>
                <DetailRow label="Host workspace" value={listing.name} />
                <DetailRow label="Slug" value={`@${listing.slug}`} />
                <DetailRow label="Tagline" value={listing.tagline || "—"} />
                <DetailRow
                  label="Submitted"
                  value={formatSubmittedAt(listing.submittedAt)}
                />
              </DetailList>
            </div>
          </section>

          <Field
            label="Moderation note (shown on reject/suspend)"
            htmlFor={`note-${listing.organizationId}`}
          >
            <Input
              id={`note-${listing.organizationId}`}
              value={note}
              onChange={(event) => onNoteChange(event.target.value)}
              placeholder="Optional feedback for the host"
            />
          </Field>
        </div>
      </Drawer>
      <ConfirmationDialog
        open={confirmReject}
        onClose={() => {
          if (!pending) setConfirmReject(false);
        }}
        onConfirm={() => {
          setConfirmReject(false);
          onReject();
        }}
        title={
          currentTab === "approved"
            ? "Suspend host listing?"
            : "Reject host listing?"
        }
        description={
          currentTab === "approved"
            ? `Unpublish "${listing.name}" from the public marketplace? The host will see your note if provided.`
            : `Reject "${listing.name}"? The host will be notified${note.trim() ? " with your review note" : ""}.`
        }
        confirmLabel={
          currentTab === "approved" ? "Suspend host" : "Reject listing"
        }
        tone="danger"
        loading={pending && activeAction === "rejected"}
      />
    </>
  );
}
