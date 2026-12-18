import { CircleAlert, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-12 text-center",
        className,
      )}
    >
      {icon ? (
        <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-canvas text-muted">
          {icon}
        </div>
      ) : null}
      <p className="text-sm font-medium text-ink">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs leading-5 text-muted">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/**
 * Empty state that distinguishes between an empty dataset and an active
 * search/filter returning zero matches, offering a reset action for the latter.
 */
export function DataEmptyState({
  hasFilters,
  onResetFilters,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  emptyAction,
  filteredIcon,
  filteredTitle = "No matching results",
  filteredDescription = "Try adjusting your search or clearing the active filters.",
  resetLabel = "Clear filters",
  className,
}: {
  hasFilters: boolean;
  onResetFilters?: () => void;
  emptyIcon?: React.ReactNode;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  filteredIcon?: React.ReactNode;
  filteredTitle?: string;
  filteredDescription?: string;
  resetLabel?: string;
  className?: string;
}) {
  if (hasFilters) {
    return (
      <EmptyState
        className={className}
        icon={filteredIcon ?? <Search className="size-4" aria-hidden />}
        title={filteredTitle}
        description={filteredDescription}
        action={
          onResetFilters ? (
            <Button size="sm" variant="outline" onClick={onResetFilters}>
              {resetLabel}
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <EmptyState
      className={className}
      icon={emptyIcon}
      title={emptyTitle}
      description={emptyDescription}
      action={emptyAction}
    />
  );
}

/**
 * Shared error state for paginated list/table views with a Retry action.
 */
export function ListErrorState({
  title,
  error,
  fallbackDescription = "Something went wrong while loading data.",
  onRetry,
  className,
}: {
  title: string;
  error: unknown;
  fallbackDescription?: string;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <EmptyState
      className={className}
      icon={<CircleAlert className="size-4 text-danger" aria-hidden />}
      title={title}
      description={error instanceof Error ? error.message : fallbackDescription}
      action={
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      }
    />
  );
}
