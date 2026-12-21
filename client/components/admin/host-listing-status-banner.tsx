"use client";

import { Alert } from "@/components/ui/alert";
import { httpGetHostListingSummary } from "@/services/http/organization-listing-api";
import { useQuery } from "@tanstack/react-query";

export function HostListingStatusBanner() {
  const query = useQuery({
    queryKey: ["host-listing-summary"],
    queryFn: httpGetHostListingSummary,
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
        Marketplace listing was not approved
        {listingReviewNote ? `: ${listingReviewNote}` : "."} Update your catalog
        and contact platform support to request another review.
      </Alert>
    );
  }

  return null;
}
