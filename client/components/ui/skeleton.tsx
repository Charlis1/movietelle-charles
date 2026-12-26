import { cn } from "@/lib/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-line/70", className)}
      aria-hidden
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
    <div className={cn("flex flex-col gap-5", className)} aria-hidden>
      <Skeleton className="h-16 w-full rounded-card bg-surface" />
      <Skeleton
        className={cn("h-96 w-full rounded-card bg-surface", contentClassName)}
      />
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
          className="flex items-center justify-between gap-4 py-4"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className="h-3.5 w-36 max-w-[60%]" />
              <Skeleton className="h-3 w-48 max-w-[80%]" />
            </div>
          </div>
          <Skeleton className="hidden h-5 w-20 sm:block" />
          <Skeleton className="h-5 w-16" />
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
        <Skeleton className="h-3 w-20 rounded-control" />
        <Skeleton className="mt-2 h-7 w-40 rounded-control" />
      </div>
      {statsCount > 0 ? (
        <div className="grid grid-cols-2 divide-y divide-line border-b border-line bg-surface lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          {Array.from({ length: statsCount }, (_, index) => (
            <div key={index} className="px-6 py-4 sm:px-7">
              <Skeleton className="h-7 w-28 rounded-control" />
              <Skeleton className="mt-2 h-3 w-20 rounded-control" />
            </div>
          ))}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-4 border-b border-line bg-surface px-6 py-3 sm:px-7">
        <div className="flex items-center gap-5">
          <Skeleton className="h-4 w-12 rounded-control" />
          <Skeleton className="h-4 w-20 rounded-control" />
          <Skeleton className="h-4 w-16 rounded-control" />
        </div>
        <Skeleton className="h-8 w-64 rounded-control" />
      </div>
      <TableRowsSkeleton rows={rows} />
    </div>
  );
}
