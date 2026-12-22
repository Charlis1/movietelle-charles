"use client";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ListErrorState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import { useActiveOrganizationSlug } from "@/services/http/organization-headers";
import {
  httpGetPropertyPublication,
  httpResubmitPropertyPublication,
  httpSubmitPropertyPublication,
} from "@/services/http/property-publication-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Circle } from "lucide-react";

function statusTone(
  status: string,
): "neutral" | "primary" | "success" | "danger" {
  if (status === "approved") {
    return "success";
  }
  if (status === "pending") {
    return "primary";
  }
  if (status === "rejected") {
    return "danger";
  }
  return "neutral";
}

function statusLabel(status: string): string {
  switch (status) {
    case "approved":
      return "Published";
    case "pending":
      return "In review";
    case "rejected":
      return "Not approved";
    default:
      return "Draft";
  }
}

export function PropertyPublicationPanel({
  propertyId,
}: {
  propertyId: string;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const activeHostSlug = useActiveOrganizationSlug();
  const query = useQuery({
    queryKey: ["property-publication", activeHostSlug, propertyId],
    queryFn: () => httpGetPropertyPublication(propertyId),
  });

  const submitMutation = useMutation({
    mutationFn: () => httpSubmitPropertyPublication(propertyId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["property-publication", activeHostSlug, propertyId],
      });
      toast.success("Submitted for review", {
        description: "Platform administrators will review this property.",
      });
    },
    onError: (error) => {
      toast.error("Could not submit", {
        description: userFacingError(error, "Fix the checklist and try again."),
      });
    },
  });

  const resubmitMutation = useMutation({
    mutationFn: () => httpResubmitPropertyPublication(propertyId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["property-publication", activeHostSlug, propertyId],
      });
      toast.success("Resubmitted for review");
    },
    onError: (error) => {
      toast.error("Could not resubmit", {
        description: userFacingError(error, "Try again."),
      });
    },
  });

  if (query.isPending) {
    return <PageSkeleton contentClassName="h-40" />;
  }

  if (query.isError) {
    return (
      <ListErrorState
        title="Publication status unavailable"
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const data = query.data;
  const issues = data.readiness.issues;
  const pendingAction = submitMutation.isPending || resubmitMutation.isPending;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>Marketplace publication</CardTitle>
          <Badge tone={statusTone(data.listingStatus)}>
            {statusLabel(data.listingStatus)}
          </Badge>
        </div>
        <p className="mt-1 text-xs text-muted">
          Approved properties appear on Explore, marketplace search, your
          storefront, and public booking.
        </p>
      </CardHeader>
      <CardBody className="space-y-4">
        {!data.hostMarketplaceListed ? (
          <Alert tone="info">
            Your host workspace must be approved on the marketplace before you
            can submit properties. Check the dashboard banner for host review
            status.
          </Alert>
        ) : null}

        {data.listingStatus === "approved" ? (
          <Alert tone="success">
            This property is live for guests. Updates to rooms and rates apply
            immediately; major policy changes may require another review later.
          </Alert>
        ) : null}

        {data.listingStatus === "pending" ? (
          <Alert tone="info">
            This property is in platform review. You can keep editing inventory
            while you wait.
          </Alert>
        ) : null}

        {data.listingStatus === "rejected" && data.listingReviewNote ? (
          <Alert tone="danger">Review feedback: {data.listingReviewNote}</Alert>
        ) : null}

        {!data.readiness.ready ? (
          <div>
            <p className="text-xs font-semibold text-ink">
              Before you can submit
            </p>
            <ul className="mt-2 space-y-1.5 text-sm text-muted">
              {issues.map((issue) => (
                <li key={issue} className="flex gap-2">
                  <Circle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {issue}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-sm text-success">
            <Check className="size-4" aria-hidden />
            Catalog checklist complete ({data.inventory.roomTypeCount} room
            types, {data.inventory.roomCount} rooms).
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {data.listingStatus === "draft" && data.hostMarketplaceListed ? (
            <Button
              type="button"
              size="sm"
              loading={pendingAction}
              disabled={!data.readiness.ready}
              onClick={() => submitMutation.mutate()}
            >
              Submit for review
            </Button>
          ) : null}
          {data.listingStatus === "rejected" ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={pendingAction}
              disabled={!data.readiness.ready}
              onClick={() => resubmitMutation.mutate()}
            >
              Resubmit for review
            </Button>
          ) : null}
        </div>
      </CardBody>
    </Card>
  );
}
