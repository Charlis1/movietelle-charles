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
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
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
