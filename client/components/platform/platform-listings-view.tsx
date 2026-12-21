"use client";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ListErrorState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/ui/skeleton";
import {
  httpGetPlatformSession,
  httpListMarketplaceListingReviews,
  httpReviewMarketplaceListing,
  type MarketplaceListingReview,
} from "@/services/http/platform-marketplace-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

type ListingTab = "pending" | "approved" | "rejected";

export function PlatformListingsView() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<ListingTab>("pending");
  const sessionQuery = useQuery({
    queryKey: ["platform-session"],
    queryFn: httpGetPlatformSession,
  });
  const listingsQuery = useQuery({
    queryKey: ["platform-listings", tab],
    queryFn: () => httpListMarketplaceListingReviews(tab),
    enabled: sessionQuery.data?.platformAdmin === true,
  });
  const [notes, setNotes] = useState<Record<string, string>>({});

  const reviewMutation = useMutation({
    mutationFn: async (input: {
      organizationId: string;
      listingStatus: "approved" | "rejected";
    }) => {
      await httpReviewMarketplaceListing(input.organizationId, {
        listingStatus: input.listingStatus,
        listingReviewNote: notes[input.organizationId] ?? "",
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["platform-listings"] });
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
        description="Approve property managers before they appear on Explore and marketplace search."
      />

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
        <p className="text-sm text-muted">No {tab} host listings.</p>
      ) : null}

      {listingsQuery.isSuccess && listingsQuery.data.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {listingsQuery.data.map((listing) => (
            <ListingReviewCard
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
              showReviewActions={tab === "pending"}
              onApprove={() =>
                reviewMutation.mutate({
                  organizationId: listing.organizationId,
                  listingStatus: "approved",
                })
              }
              onReject={() =>
                reviewMutation.mutate({
                  organizationId: listing.organizationId,
                  listingStatus: "rejected",
                })
              }
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ListingReviewCard({
  listing,
  note,
  onNoteChange,
  pending,
  showReviewActions,
  onApprove,
  onReject,
}: {
  listing: MarketplaceListingReview;
  note: string;
  onNoteChange: (value: string) => void;
  pending: boolean;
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
            <Button type="button" disabled={pending} onClick={onApprove}>
              Approve listing
            </Button>
            <Button
              type="button"
              variant="secondary"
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
