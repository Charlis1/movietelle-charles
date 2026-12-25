"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { useOrganizationScope } from "@/components/providers/organization-provider";
import { DropdownMenu } from "@/components/ui/dropdown";
import { authClient } from "@/lib/auth/client";
import { hostDeskHref } from "@/lib/host-desk-path";
import { useMounted } from "@/lib/use-mounted";
import { clearAdminAccessTokenCache } from "@/services/http/admin-fetch";
import { httpGetStaffProfile } from "@/services/http/staff-profile-api";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, LogOut, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function AdminUserMenu({ collapsed = false }: { collapsed?: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hostSlug } = useOrganizationScope();
  const { data } = useAppData();
  const { data: session } = authClient.useSession();
  const mounted = useMounted();
  const userId = session?.user?.id;
  const email = session?.user?.email;
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const [profileName, setProfileName] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let cancelled = false;
    void httpGetStaffProfile()
      .then((profile) => {
        if (cancelled) {
          return;
        }
        setLoadedForUserId(userId);
        setProfileName(
          profile
            ? `${profile.firstName} ${profile.lastName}`
            : (email ?? null),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedForUserId(userId);
          setProfileName(email ?? null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId, email]);

  const workspaceName = data.settings.propertyName;
  const primaryLabel =
    mounted && loadedForUserId === userId && profileName
      ? profileName
      : mounted && email
        ? email
        : workspaceName;
  const secondaryLabel = mounted && email ? email : "Workspace";

  return (
    <DropdownMenu
      ariaLabel="Account and workspace menu"
      variant="ghost"
      size={collapsed ? "icon" : "sm"}
      side="top"
      align="left"
      triggerClassName={
        collapsed
          ? "size-9 p-0"
          : "h-auto w-full justify-between px-1.5 py-1.5 text-left"
      }
      menuClassName={collapsed ? "min-w-48" : "w-full min-w-0"}
      icon={
        collapsed ? (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-medium text-surface">
            {(primaryLabel || "M").trim().charAt(0).toUpperCase()}
          </span>
        ) : undefined
      }
      label={
        collapsed ? undefined : (
          <span className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-medium text-surface">
              {(primaryLabel || "M").trim().charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-ink">
                {primaryLabel}
              </span>
              {secondaryLabel !== primaryLabel ? (
                <span className="block truncate text-[11px] font-normal text-muted">
                  {secondaryLabel}
                </span>
              ) : null}
            </span>
          </span>
        )
      }
      items={[
        {
          label: "Settings",
          icon: <Settings2 className="size-3.5" aria-hidden />,
          onSelect: () => router.push(hostDeskHref(hostSlug, "/settings")),
        },
        {
          label: "Guest portal",
          icon: <ArrowUpRight className="size-3.5" aria-hidden />,
          onSelect: () => router.push("/check-in"),
        },
        {
          label: "Sign out",
          icon: <LogOut className="size-3.5" aria-hidden />,
          tone: "danger",
          onSelect: async () => {
            clearAdminAccessTokenCache();
            await authClient.signOut();
            queryClient.clear();
            router.replace("/auth/sign-in");
          },
        },
      ]}
    />
  );
}
