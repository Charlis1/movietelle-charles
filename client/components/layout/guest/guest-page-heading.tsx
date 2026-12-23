import { type BreadcrumbItem, Breadcrumbs } from "@/components/ui/breadcrumbs";
import { cn } from "@/lib/cn";

/**
 * Uniform V26 editorial page heading shared by all guest portal screens,
 * aligned with PublicPageHeading for site-wide consistency.
 */
export function GuestPageHeading({
  breadcrumbs,
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  breadcrumbs?: BreadcrumbItem[];
  eyebrow: string;
  title: string;
  description: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-8 flex flex-col gap-4 border-b border-mt-line pb-8 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="max-w-2xl">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <Breadcrumbs items={breadcrumbs} tone="editorial" />
        ) : (
          <p className="text-[11px] font-semibold tracking-[0.16em] text-mt-rose-ink uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-2 font-heading text-[clamp(30px,4vw,44px)] leading-[1.1] font-medium tracking-[-0.02em] text-mt-ink">
          {title}
        </h1>
        <p className="mt-2.5 text-[14.5px] leading-relaxed text-mt-muted">
          {description}
        </p>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
