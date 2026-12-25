import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import type { LucideIcon } from "lucide-react";

export type StatTone =
  | "neutral"
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "info";

const toneStyles: Record<StatTone, string> = {
  neutral: "bg-canvas text-muted",
  primary: "bg-primary/8 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/12 text-warning",
  danger: "bg-danger/10 text-danger",
  info: "bg-info/10 text-info",
};

const iconTones: Record<StatTone, string> = {
  neutral: "text-muted",
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  info: "text-info",
};

const base =
  "flex w-full flex-col rounded-card border border-line bg-surface p-4 text-left shadow-subtle";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
  onClick,
  selected,
  compact = false,
  className,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  tone?: StatTone;
  onClick?: () => void;
  selected?: boolean;
  compact?: boolean;
  className?: string;
}) {
  if (compact) {
    const content = (
      <>
        {Icon ? (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-canvas">
            <Icon className={cn("size-4", iconTones[tone])} aria-hidden />
          </span>
        ) : null}
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold tabular-nums text-ink">
            {value}
          </p>
          <p className="text-[11px] text-muted">{label}</p>
        </div>
      </>
    );
    const compactBase = "flex w-full items-center gap-3 p-4 text-left";

    if (onClick) {
      return (
        <button
          type="button"
          onClick={onClick}
          aria-pressed={selected}
          className={cn(
            compactBase,
            "transition-colors hover:bg-canvas/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45",
            selected && "bg-primary/5",
            className,
          )}
        >
          {content}
        </button>
      );
    }

    return <div className={cn(compactBase, className)}>{content}</div>;
  }

  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="font-brand text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">
          {label}
        </span>
        {Icon ? (
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-control",
              toneStyles[tone],
            )}
          >
            <Icon className="size-4" aria-hidden />
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-[-0.02em] tabular-nums text-ink">
        {value}
      </p>
      {hint ? <p className="mt-1 text-[11px] text-muted">{hint}</p> : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        className={cn(
          base,
          "transition-colors hover:border-secondary/50",
          selected && "border-primary bg-primary/5",
          className,
        )}
      >
        {content}
      </button>
    );
  }

  return <div className={cn(base, className)}>{content}</div>;
}

const groupColumns: Record<2 | 3 | 4, string> = {
  2: "sm:grid-cols-2 sm:divide-x sm:divide-y-0",
  3: "sm:grid-cols-3 sm:divide-x sm:divide-y-0",
  4: "sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4",
};

/**
 * Shared card container for `StatCard` items using `compact`.
 * Ensures compact stat rows always have a surface, border, and dividers.
 */
export function StatCardGroup({
  columns = 3,
  className,
  children,
}: {
  columns?: 2 | 3 | 4;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Card
      className={cn(
        "grid divide-y divide-line",
        groupColumns[columns],
        className,
      )}
    >
      {children}
    </Card>
  );
}
