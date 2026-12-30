import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface SkeletonProps {
  /** When false, renders children as-is (or null if standalone). Defaults to true. */
  loading?: boolean;
  /** Optional children to wrap for intrinsic, zero-CLS sizing. */
  children?: ReactNode;
  /** Additional classes for the skeleton container or standalone box. */
  className?: string;
  /** Wrapper element when wrapping children. Defaults to "span" for inline-safe wrapping. */
  as?: "span" | "div";
}

export function Skeleton({
  loading = true,
  children,
  className,
  as = "span",
}: SkeletonProps) {
  if (children !== undefined) {
    if (!loading) {
      return <>{children}</>;
    }
    const Tag = as;
    return (
      <Tag className={cn("skeleton-wrap", className)} aria-hidden="true">
        {children}
      </Tag>
    );
  }

  if (!loading) {
    return null;
  }

  return (
    <div
      className={cn("skeleton-shimmer rounded-md", className)}
      aria-hidden="true"
    />
  );
}

export function PageSkeleton({
  className,
  contentClassName,
}: {
  className?: string;
  contentClassName?: string;
}) {
  return (
    <div
      className={cn("flex flex-col gap-5", className)}
      aria-busy="true"
      aria-label="Loading page"
    >
      <div className="rounded-card border border-line bg-surface px-6 py-4">
        <Skeleton className="text-[11px] uppercase tracking-[0.06em]">
          Loading section
        </Skeleton>
        <div className="mt-1.5">
          <Skeleton className="font-heading text-2xl font-normal">
            Loading page title
          </Skeleton>
        </div>
      </div>
      <div
        className={cn(
          "min-h-96 rounded-card border border-line bg-surface p-6",
          contentClassName,
        )}
      >
        <div className="space-y-4">
          <Skeleton as="div" className="block text-sm leading-relaxed">
            Loading primary content block with intrinsic typography height.
          </Skeleton>
          <Skeleton as="div" className="block text-sm leading-relaxed">
            Loading secondary details and workspace metrics.
          </Skeleton>
        </div>
      </div>
    </div>
  );
}

export function TableRowsSkeleton({
  rows = 6,
  className,
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "divide-y divide-line border-b border-line bg-surface px-6 sm:px-7",
        className,
      )}
      aria-busy="true"
      aria-label="Loading rows"
    >
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={`row-${index}`}
          className="flex items-center justify-between gap-4 py-3.5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Skeleton className="w-fit max-w-[60%] text-sm font-medium leading-snug">
                Guest Reservation Name
              </Skeleton>
              <Skeleton className="w-fit max-w-[80%] text-xs leading-snug">
                RES-2026-0001 · Deluxe Suite · 2 nights
              </Skeleton>
            </div>
          </div>
          <Skeleton className="hidden text-xs font-medium sm:inline-block">
            Confirmed
          </Skeleton>
          <Skeleton className="text-sm font-medium tabular-nums">
            ₱12,400
          </Skeleton>
        </div>
      ))}
    </div>
  );
}

export function WorkspaceTableSkeleton({
  label = "Loading workspace",
  statsCount = 0,
  rows = 5,
}: {
  label?: string;
  statsCount?: number;
  rows?: number;
}) {
  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy="true"
      aria-label={label}
    >
      <div className="border-b border-line bg-canvas px-6 py-4 sm:px-7">
        <p className="font-mono text-[11px] tracking-[0.06em] uppercase">
          <Skeleton>Workspace</Skeleton>
        </p>
        <h1 className="mt-1 font-sans text-xl font-semibold tracking-[-0.02em] sm:text-2xl">
          <Skeleton>Loading workspace</Skeleton>
        </h1>
      </div>
      {statsCount > 0 ? (
        <div className="grid grid-cols-2 divide-y divide-line border-b border-line bg-surface lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          {Array.from({ length: statsCount }, (_, index) => (
            <div key={index} className="px-6 py-4 sm:px-7">
              <div className="font-heading text-2xl font-normal tabular-nums sm:text-[28px]">
                <Skeleton>₱124,500</Skeleton>
              </div>
              <p className="mt-1 text-xs">
                <Skeleton>Metric summary</Skeleton>
              </p>
            </div>
          ))}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-4 border-b border-line bg-surface px-6 py-3 sm:px-7">
        <div className="flex items-center gap-5 text-sm">
          <Skeleton>All</Skeleton>
          <Skeleton>Needs attention</Skeleton>
          <Skeleton>Upcoming</Skeleton>
        </div>
        <div className="h-9 w-64 max-w-full rounded-control border border-line bg-canvas px-3 py-2 text-sm">
          <Skeleton>Search records...</Skeleton>
        </div>
      </div>
      <TableRowsSkeleton rows={rows} />
    </div>
  );
}
