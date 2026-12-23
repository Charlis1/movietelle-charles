import { type BreadcrumbItem, Breadcrumbs } from "@/components/ui/breadcrumbs";
import { cn } from "@/lib/cn";

export function PageHeader({
  breadcrumbs,
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  breadcrumbs?: BreadcrumbItem[];
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <Breadcrumbs items={breadcrumbs} tone="workspace" />
        ) : null}
        {eyebrow ? (
          <p className="mb-1 text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
