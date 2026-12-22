"use client";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ListErrorState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import {
  httpGetPlatformSession,
  httpListMarketplaceListingReviews,
  httpListMarketplacePropertyListingReviews,
  httpReviewMarketplaceListing,
  httpReviewMarketplacePropertyListing,
  type MarketplaceListingReview,
  type MarketplacePropertyListingReview,
} from "@/services/http/platform-marketplace-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

type ListingTab = "pending" | "approved" | "rejected";
type ReviewScope = "hosts" | "properties";

export function PlatformListingsView() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<ListingTab>("pending");
  const [scope, setScope] = useState<ReviewScope>("properties");
  const [activeReview, setActiveReview] = useState<{
    id: string;
    listingStatus: "approved" | "rejected";
  } | null>(null);
  const sessionQuery = useQuery({
    queryKey: ["platform-session"],
    queryFn: httpGetPlatformSession,
  });
  const hostListingsQuery = useQuery({
    queryKey: ["platform-listings", "hosts", tab],
    queryFn: () => httpListMarketplaceListingReviews(tab),
    enabled: sessionQuery.data?.platformAdmin === true && scope === "hosts",
  });
  const propertyListingsQuery = useQuery({
    queryKey: ["platform-listings", "properties", tab],
    queryFn: () => httpListMarketplacePropertyListingReviews(tab),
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
      listingStatus: "approved" | "rejected";
      label: string;
    }) => {
      if (input.scope === "hosts") {
        await httpReviewMarketplaceListing(input.id, {
          listingStatus: input.listingStatus,
          listingReviewNote: notes[input.id] ?? "",
        });
        return;
      }
      await httpReviewMarketplacePropertyListing(input.id, {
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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["platform-listings"] }),
        queryClient.invalidateQueries({ queryKey: ["property-publication"] }),
        queryClient.invalidateQueries({ queryKey: ["host-listing-summary"] }),
      ]);
      const actionLabel =
        variables.listingStatus === "approved" ? "approved" : "rejected";
      toast.success(
        `${variables.scope === "hosts" ? "Host workspace" : "Property"} ${actionLabel}`,
        {
          description: `${variables.label} moved to the ${actionLabel} tab.`,
        },
      );
    },
    onError: (error, variables) => {
      const action =
        variables.listingStatus === "approved" ? "approve" : "reject";
      toast.error(`Could not ${action} listing`, {
        description: userFacingError(error, "Please try again."),
      });
    },
    onSettled: () => {
      setActiveReview(null);
    },
  });

  if (sessionQuery.isPending) {
    return <PageSkeleton />;
  }

  if (!sessionQuery.data?.platformAdmin) {
    return (
      <div className="rounded-card border border-line bg-surface p-6 text-sm text-muted">
        Platform administrator access is required. Set{" "}
        <code className="text-xs">PLATFORM_ADMIN_USER_IDS</code> on the API for
        your Neon Auth user id.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Platform"
        title="Marketplace listing reviews"
        description="Approve hosts and individual properties before they appear on Explore, search, and booking."
      />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["properties", "Properties"],
            ["hosts", "Host workspaces"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={scope === value ? "primary" : "secondary"}
            onClick={() => setScope(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["pending", "Pending"],
            ["approved", "Approved"],
            ["rejected", "Rejected"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={tab === value ? "primary" : "secondary"}
            onClick={() => setTab(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      {listingsQuery.isPending ? (
        <PageSkeleton contentClassName="h-64" />
      ) : null}

      {listingsQuery.isError ? (
        <ListErrorState
          title="Unable to load listings"
          error={listingsQuery.error}
          onRetry={() => void listingsQuery.refetch()}
        />
      ) : null}

      {listingsQuery.isSuccess && listingsQuery.data.length === 0 ? (
        <p className="text-sm text-muted">
          No {tab} {scope === "hosts" ? "host" : "property"} listings.
        </p>
      ) : null}

      {listingsQuery.isSuccess && listingsQuery.data.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {scope === "hosts"
            ? (hostListingsQuery.data ?? []).map((listing) => (
                <HostListingReviewCard
                  key={listing.organizationId}
                  listing={listing}
                  note={notes[listing.organizationId] ?? ""}
                  onNoteChange={(value) =>
                    setNotes((current) => ({
                      ...current,
                      [listing.organizationId]: value,
                    }))
                  }
                  pending={reviewMutation.isPending}
                  activeAction={
                    activeReview?.id === listing.organizationId
                      ? activeReview.listingStatus
                      : null
                  }
                  showReviewActions={tab === "pending"}
                  onApprove={() =>
                    reviewMutation.mutate({
                      id: listing.organizationId,
                      scope: "hosts",
                      listingStatus: "approved",
                      label: listing.name,
                    })
                  }
                  onReject={() =>
                    reviewMutation.mutate({
                      id: listing.organizationId,
                      scope: "hosts",
                      listingStatus: "rejected",
                      label: listing.name,
                    })
                  }
                />
              ))
            : (propertyListingsQuery.data ?? []).map((listing) => (
                <PropertyListingReviewCard
                  key={listing.propertyId}
                  listing={listing}
                  note={notes[listing.propertyId] ?? ""}
                  onNoteChange={(value) =>
                    setNotes((current) => ({
                      ...current,
                      [listing.propertyId]: value,
                    }))
                  }
                  pending={reviewMutation.isPending}
                  activeAction={
                    activeReview?.id === listing.propertyId
                      ? activeReview.listingStatus
                      : null
                  }
                  showReviewActions={tab === "pending"}
                  onApprove={() =>
                    reviewMutation.mutate({
                      id: listing.propertyId,
                      scope: "properties",
                      listingStatus: "approved",
                      label: listing.propertyName,
                    })
                  }
                  onReject={() =>
                    reviewMutation.mutate({
                      id: listing.propertyId,
                      scope: "properties",
                      listingStatus: "rejected",
                      label: listing.propertyName,
                    })
                  }
                />
              ))}
        </ul>
      ) : null}
    </div>
  );
}

function HostListingReviewCard({
  listing,
  note,
  onNoteChange,
  pending,
  activeAction,
  showReviewActions,
  onApprove,
  onReject,
}: {
  listing: MarketplaceListingReview;
  note: string;
  onNoteChange: (value: string) => void;
  pending: boolean;
  activeAction: "approved" | "rejected" | null;
  showReviewActions: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <li className="rounded-card border border-line bg-surface p-5 shadow-subtle">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">{listing.name}</h2>
          <p className="font-mono text-xs text-muted">@{listing.slug}</p>
          {listing.tagline ? (
            <p className="mt-2 text-sm text-muted">{listing.tagline}</p>
          ) : null}
        </div>
      </div>
      {showReviewActions ? (
        <>
          <Field
            label="Review note (shown on reject)"
            htmlFor={`note-${listing.organizationId}`}
            className="mt-4"
          >
            <Input
              id={`note-${listing.organizationId}`}
              value={note}
              onChange={(event) => onNoteChange(event.target.value)}
              placeholder="Optional feedback for the host"
            />
          </Field>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              loading={activeAction === "approved"}
              disabled={pending}
              onClick={onApprove}
            >
              Approve listing
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={activeAction === "rejected"}
              disabled={pending}
              onClick={onReject}
            >
              Reject
            </Button>
          </div>
        </>
      ) : (
        <p className="mt-4 text-xs text-muted">
          Status: {listing.listingStatus}
          {listing.submittedAt
            ? ` · submitted ${new Date(listing.submittedAt).toLocaleDateString()}`
            : null}
        </p>
      )}
    </li>
  );
}

function PropertyListingReviewCard({
  listing,
  note,
  onNoteChange,
  pending,
  activeAction,
  showReviewActions,
  onApprove,
  onReject,
}: {
  listing: MarketplacePropertyListingReview;
  note: string;
  onNoteChange: (value: string) => void;
  pending: boolean;
  activeAction: "approved" | "rejected" | null;
  showReviewActions: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <li className="rounded-card border border-line bg-surface p-5 shadow-subtle">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            {listing.propertyName}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {listing.hostName} · @{listing.hostSlug}
            {listing.city ? ` · ${listing.city}` : ""}
          </p>
          <p className="mt-2 text-sm text-muted">
            {listing.inventory.roomTypeCount} room types ·{" "}
            {listing.inventory.roomCount} rooms
          </p>
          {!listing.readiness.ready ? (
            <ul className="mt-2 list-inside list-disc text-xs text-muted">
              {listing.readiness.issues.slice(0, 4).map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
      {showReviewActions ? (
        <>
          <Field
            label="Review note (shown on reject)"
            htmlFor={`property-note-${listing.propertyId}`}
            className="mt-4"
          >
            <Input
              id={`property-note-${listing.propertyId}`}
              value={note}
              onChange={(event) => onNoteChange(event.target.value)}
              placeholder="Optional feedback for the host"
            />
          </Field>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              loading={activeAction === "approved"}
              disabled={pending}
              onClick={onApprove}
            >
              Approve property
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={activeAction === "rejected"}
              disabled={pending}
              onClick={onReject}
            >
              Reject
            </Button>
          </div>
        </>
      ) : (
        <p className="mt-4 text-xs text-muted">
          Status: {listing.listingStatus}
          {listing.submittedAt
            ? ` · submitted ${new Date(listing.submittedAt).toLocaleDateString()}`
            : null}
          {listing.listingReviewNote
            ? ` · note: ${listing.listingReviewNote}`
            : null}
        </p>
      )}
    </li>
  );
}
