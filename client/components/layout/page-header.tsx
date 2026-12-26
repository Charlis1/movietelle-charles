import { type BreadcrumbItem, Breadcrumbs } from "@/components/ui/breadcrumbs";
import { cn } from "@/lib/cn";

export function PageHeader({
  breadcrumbs,
  eyebrow,
  title,
  description,
  actions,
  variant = "default",
  className,
}: {
  breadcrumbs?: BreadcrumbItem[];
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  variant?: "default" | "full-bleed";
  className?: string;
}) {
  if (variant === "full-bleed") {
    return (
      <section
        aria-label={`${title} header`}
        className={cn(
          "flex flex-col gap-3 border-b border-line bg-canvas px-6 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-7",
          className,
        )}
      >
        <div className="min-w-0">
          {breadcrumbs && breadcrumbs.length > 0 ? (
            <Breadcrumbs items={breadcrumbs} tone="workspace" />
          ) : null}
          {eyebrow ? (
            <p className="mb-1 font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="font-heading text-2xl leading-tight font-normal tracking-[-0.015em] text-ink sm:text-[28px]">
            {title}
          </h1>
          {description ? (
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </section>
    );
  }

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
          <p className="mb-1 font-brand text-[10px] font-semibold tracking-[0.16em] text-mt-rose-ink uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-heading text-2xl font-medium tracking-[-0.015em] text-ink sm:text-[26px]">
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
