"use client";

import { buttonStyles } from "@/components/ui/button";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import {
  ArrowLeftRight,
  ClipboardCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";

const UNLOCK_ITEMS = [
  {
    icon: ClipboardCheck,
    title: "Live check-in queue",
    description: "Track pre-registration, pending forms, and urgent reviews.",
  },
  {
    icon: ArrowLeftRight,
    title: "Arrivals & departures",
    description: "Daily turnover schedule paired with guest arrival status.",
  },
  {
    icon: Sparkles,
    title: "Room & staff readiness",
    description:
      "Housekeeping, maintenance, and room turnover tasks in one list.",
  },
  {
    icon: TrendingUp,
    title: "Business pulse",
    description:
      "14-day occupancy trend and monthly revenue across properties.",
  },
] as const;

export function OverviewEmptyState() {
  const deskHref = useHostDeskHref();

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col border-b border-line bg-surface">
      {/* Header Band */}
      <section className="relative border-b border-line bg-canvas px-6 py-7 sm:px-8">
        <div
          className="absolute top-0 left-0 h-0.5 w-16 bg-primary"
          aria-hidden
        />
        <p className="font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
          New workspace · Getting started
        </p>
        <div className="mt-2 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h1 className="font-sans text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-[30px]">
              Set up your host{" "}
              <span className="font-heading font-normal italic">workspace</span>
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-muted">
              Add your first property and room inventory to unlock live
              check-ins, arrivals, and booking revenue.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-muted">
              0 of 4 steps completed
            </span>
            <progress
              value={0}
              max={4}
              aria-label="Setup progress"
              className="h-1.5 w-24 appearance-none bg-line [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-primary"
            />
          </div>
        </div>
      </section>

      {/* 58 / 42 Split */}
      <div className="grid flex-1 grid-cols-1 xl:grid-cols-[1.38fr_1fr]">
        {/* Left: 4-step catalog setup */}
        <section
          className="border-b border-line xl:border-r xl:border-b-0"
          aria-labelledby="empty-setup-heading"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line bg-mt-bg-alt/60 px-6 py-3.5 sm:px-8">
            <h2
              id="empty-setup-heading"
              className="font-heading text-lg font-normal text-ink"
            >
              Bookable catalog setup
            </h2>
            <span className="font-mono text-[10px] tracking-[0.12em] text-muted uppercase">
              Step 01 active
            </span>
          </div>

          <ol className="divide-y divide-line bg-surface">
            <li className="flex flex-col gap-4 border-l-2 border-l-primary bg-surface px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <div className="flex items-start gap-4">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-primary font-mono text-[11px] font-medium tabular-nums text-primary">
                  01
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    Create a property
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Add address, policies, check-in rules, and cancellation
                    terms.
                  </p>
                </div>
              </div>
              <div className="shrink-0 pl-11 sm:pl-0">
                <Link
                  href={deskHref("/admin/properties")}
                  className={buttonStyles({
                    variant: "primary",
                    size: "sm",
                    className: "rounded-[2px]! shadow-none!",
                  })}
                >
                  Add property
                </Link>
              </div>
            </li>

            <li className="flex flex-col gap-2 bg-surface px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <div className="flex items-start gap-4">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-line font-mono text-[11px] tabular-nums text-muted">
                  02
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    Add rooms &amp; rates
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Link bookable room types with nightly pricing and guest
                    capacity.
                  </p>
                </div>
              </div>
              <span className="shrink-0 pl-11 font-mono text-[11px] text-muted sm:pl-0">
                Requires step 01
              </span>
            </li>

            <li className="flex flex-col gap-2 bg-surface px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <div className="flex items-start gap-4">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-line font-mono text-[11px] tabular-nums text-muted">
                  03
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    Submit for marketplace review
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Send your catalog for verification before guests can book.
                  </p>
                </div>
              </div>
              <span className="shrink-0 pl-11 font-mono text-[11px] text-muted sm:pl-0">
                Pending rooms
              </span>
            </li>

            <li className="flex flex-col gap-2 bg-surface px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <div className="flex items-start gap-4">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-line font-mono text-[11px] tabular-nums text-muted">
                  04
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    Preview your storefront
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Open your live host site and run a quick test booking.
                  </p>
                </div>
              </div>
              <span className="shrink-0 pl-11 font-mono text-[11px] text-muted sm:pl-0">
                After approval
              </span>
            </li>
          </ol>
        </section>

        {/* Right: What unlocks here */}
        <aside
          className="flex flex-col bg-surface"
          aria-labelledby="unlocks-heading"
        >
          <div className="border-b border-line bg-mt-bg-alt/60 px-6 py-3.5 sm:px-8">
            <h2
              id="unlocks-heading"
              className="font-heading text-lg font-normal text-ink"
            >
              What unlocks here
            </h2>
          </div>

          <ul className="divide-y divide-line">
            {UNLOCK_ITEMS.map(({ icon: Icon, title, description }) => (
              <li
                key={title}
                className="flex items-start gap-3.5 px-6 py-4.5 sm:px-8"
              >
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[2px] border border-line bg-canvas text-muted">
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    {description}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="border-t border-line bg-canvas/60 px-6 py-4 text-xs text-muted sm:px-8">
            Once your first property is created, this overview switches to your
            live shift desk automatically.
          </div>
        </aside>
      </div>
    </div>
  );
}
