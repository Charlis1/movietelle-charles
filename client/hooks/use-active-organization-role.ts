"use client";

import { listHostMemberships } from "@/controllers/memberships-controller";
import { useActiveOrganizationSlug } from "@/hooks/use-active-organization-slug";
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
  const membershipsQuery = useQuery({
    queryKey: ["host-memberships"],
    queryFn: listHostMemberships,
    enabled: Boolean(activeSlug),
    staleTime: 60_000,
    retry: false,
  });

  const rawRole = membershipsQuery.data?.find(
    (entry) => entry.slug === activeSlug,
  )?.role;
  const role: ActiveWorkspaceRole | null =
    rawRole === "owner" || rawRole === "admin" || rawRole === "staff"
      ? rawRole
      : null;

  return {
    role,
    isLoading: Boolean(activeSlug) && membershipsQuery.isPending,
    isOwner: role === "owner",
    isAdminOrOwner: role === "owner" || role === "admin",
    isStaffOnly: role === "staff",
  };
}
