import { cn } from "@/lib/cn";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  iconClassName,
  titleClassName,
  descriptionClassName,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  iconClassName?: string;
  titleClassName?: string;
  descriptionClassName?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-12 text-center",
        className,
      )}
    >
      {icon ? (
        <div
          className={cn(
            "mb-3 flex size-10 items-center justify-center",
            iconClassName ?? "rounded-full bg-canvas text-muted",
          )}
        >
          {icon}
        </div>
      ) : null}
      <p className={titleClassName ?? "text-sm font-medium text-ink"}>
        {title}
      </p>
      {description ? (
        <p
          className={
            descriptionClassName ?? "mt-1 max-w-sm text-xs leading-5 text-muted"
          }
        >
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
