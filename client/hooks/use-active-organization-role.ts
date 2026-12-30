"use client";

import { listHostMemberships } from "@/controllers/memberships-controller";
import { useActiveOrganizationSlug } from "@/hooks/use-active-organization-slug";
import { authClient } from "@/lib/auth/client";
import { useQuery } from "@tanstack/react-query";

export type ActiveWorkspaceRole = "owner" | "admin" | "staff";

export function useActiveOrganizationRole(): {
  role: ActiveWorkspaceRole | null;
  isLoading: boolean;
  isOwner: boolean;
  isAdminOrOwner: boolean;
  isStaffOnly: boolean;
} {
  const activeSlug = useActiveOrganizationSlug();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const membershipsQuery = useQuery({
    queryKey: ["host-memberships", userId],
    queryFn: listHostMemberships,
    enabled: Boolean(userId),
    staleTime: 60_000,
    retry: false,
  });

  const matched = activeSlug
    ? membershipsQuery.data?.find((entry) => entry.slug === activeSlug)
    : membershipsQuery.data?.[0];
  const rawRole = matched?.role;
  const role: ActiveWorkspaceRole | null =
    rawRole === "owner" || rawRole === "admin" || rawRole === "staff"
      ? rawRole
      : null;

  return {
    role,
    isLoading:
      sessionPending || (Boolean(userId) && membershipsQuery.isPending),
    isOwner: role === "owner",
    isAdminOrOwner: role === "owner" || role === "admin",
    isStaffOnly: role === "staff",
  };
}
