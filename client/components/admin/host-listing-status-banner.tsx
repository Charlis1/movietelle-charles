"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  httpGetHostListingSummary,
  httpResubmitHostListing,
} from "@/services/http/organization-listing-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export function HostListingStatusBanner() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["host-listing-summary"],
    queryFn: httpGetHostListingSummary,
  });
  const resubmit = useMutation({
    mutationFn: httpResubmitHostListing,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["host-listing-summary"],
      });
    },
  });

  if (!query.isSuccess) {
    return null;
  }

  const { listingStatus, listingReviewNote, marketplaceListed } = query.data;

  if (marketplaceListed && listingStatus === "approved") {
    return null;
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
