"use client";

import { buttonStyles } from "@/components/ui/button";
import { hostDeskHref } from "@/lib/host-desk-path";
import { formatOrganizationRole } from "@/lib/organization-role";
import Link from "next/link";
import { type HostMembership } from "@/controllers/memberships-controller";

export function HostWorkspacePicker({
  deskPath,
  memberships = [],
  errorMessage,
}: {
  deskPath: string;
  memberships?: HostMembership[];
  errorMessage?: string;
}) {
  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6 px-4 py-16 sm:px-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">
          Host workspace
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-ink">
          Choose a property manager
        </h1>
        {errorMessage ? (
          <p className="mt-3 text-sm leading-6 text-muted">{errorMessage}</p>
        ) : (
          <p className="mt-3 text-sm leading-6 text-muted">
            Your account can access multiple hosts. Open the workspace you want
            to manage.
          </p>
        )}
      </div>
      {memberships.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {memberships.map((membership) => (
            <li key={membership.organizationId}>
              <Link
                href={hostDeskHref(membership.slug, deskPath)}
                className={buttonStyles({
                  variant: "secondary",
                  className: "w-full justify-between gap-3",
                })}
              >
                <span className="min-w-0 truncate">{membership.name}</span>
                <span className="shrink-0 text-xs text-muted">
                  {formatOrganizationRole(membership.role)} ·{" "}
                  <span className="font-mono">@{membership.slug}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Link
          href="/become-a-host"
          className={buttonStyles({ variant: "secondary" })}
        >
          List your properties
        </Link>
        <Link href="/explore" className={buttonStyles({ variant: "ghost" })}>
          Browse marketplace
        </Link>
      </div>
    </div>
  );
}
