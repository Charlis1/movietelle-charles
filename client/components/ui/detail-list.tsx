import { cn } from "@/lib/cn";

export function DetailList({
  children,
  className,
  divided = true,
}: {
  children: React.ReactNode;
  className?: string;
  divided?: boolean;
}) {
  return (
    <dl className={cn(divided && "divide-y divide-line", className)}>
      {children}
    </dl>
  );
}

export function DetailRow({
  label,
  value,
  icon,
  className,
  variant = "row",
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
  /** "stacked" puts the label above the value, with the icon leading. */
  variant?: "row" | "stacked";
}) {
  if (variant === "stacked") {
    return (
      <div className={cn("flex items-start gap-3 py-2.5", className)}>
        {icon ? <span className="mt-0.5 text-muted">{icon}</span> : null}
        <div className="min-w-0 flex-1">
          <dt className="text-[11px] text-muted">{label}</dt>
          <dd className="mt-0.5 text-[13px] leading-5 text-ink">{value}</dd>
        </div>
      </div>
    );
  }
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0",
        className,
      )}
    >
      <dt className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
        {icon ? <span className="shrink-0">{icon}</span> : null}
        {label}
      </dt>
      <dd className="min-w-0 max-w-[68%] break-words text-right text-xs font-medium text-ink">
        {value}
      </dd>
    </div>
  );
}
