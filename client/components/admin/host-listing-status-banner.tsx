"use client";

import { Alert } from "@/components/ui/alert";
import { Button, buttonStyles } from "@/components/ui/button";
import Link from "next/link";
import { useActiveOrganizationSlug } from "@/services/http/organization-headers";
import {
  httpGetHostListingSummary,
  httpResubmitHostListing,
} from "@/services/http/organization-listing-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

function listingLiveDismissKey(slug: string) {
  return `movietelle:listing-live-banner:${slug}`;
}

export function HostListingStatusBanner() {
  const queryClient = useQueryClient();
  const activeHostSlug = useActiveOrganizationSlug();
  const query = useQuery({
    queryKey: ["host-listing-summary", activeHostSlug],
    queryFn: httpGetHostListingSummary,
  });
  const [liveDismissed, setLiveDismissed] = useState(false);
  const resubmit = useMutation({
    mutationFn: httpResubmitHostListing,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["host-listing-summary", activeHostSlug],
      });
    },
  });

  if (!query.isSuccess) {
    return null;
  }

  const { listingStatus, listingReviewNote, marketplaceListed, slug } =
    query.data;

  if (marketplaceListed && listingStatus === "approved") {
    const dismissed =
      liveDismissed ||
      (typeof window !== "undefined" &&
        window.localStorage.getItem(listingLiveDismissKey(slug)) === "1");
    if (dismissed) {
      return null;
    }
    return (
      <Alert tone="success" className="border-success/25 bg-success/8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Your host is live on the marketplace. Guests can find you on Explore
            and book your properties.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/hosts/${encodeURIComponent(slug)}`}
              className={buttonStyles({ size: "sm", variant: "secondary" })}
            >
              View storefront
            </Link>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                window.localStorage.setItem(listingLiveDismissKey(slug), "1");
                setLiveDismissed(true);
              }}
            >
              Dismiss
            </Button>
          </div>
        </div>
      </Alert>
    );
  }

  if (listingStatus === "pending") {
    return (
      <Alert tone="info" className="border-primary/20 bg-primary/5">
        Your marketplace listing is in review. You can set up properties and
        rates now; Explore will show your host after approval.
      </Alert>
    );
  }

  if (listingStatus === "rejected") {
    return (
      <Alert tone="danger">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Marketplace listing was not approved
            {listingReviewNote ? `: ${listingReviewNote}` : "."} Update your
            catalog, then request another review.
          </p>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={resubmit.isPending}
            onClick={() => resubmit.mutate()}
          >
            Resubmit for review
          </Button>
        </div>
      </Alert>
    );
  }

  return null;
}
