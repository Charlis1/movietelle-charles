import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { type BreadcrumbItem, Breadcrumbs } from "@/components/ui/breadcrumbs";
import { cn } from "@/lib/cn";

/**
 * Subtle, familiar underlined back link for inner pages instead of heavy CTAs.
 */
export function PublicBackLink({
  href,
  label,
  className,
}: {
  href: string;
  label: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-mt-muted underline decoration-mt-line underline-offset-4 transition-colors duration-150 ease-out hover:text-mt-burgundy hover:decoration-mt-burgundy active:scale-[0.98]",
        className,
      )}
    >
      <ArrowLeft
        className="size-3.5 shrink-0 transition-transform duration-150 ease-out group-hover:-translate-x-0.5"
        aria-hidden
      />
      <span>{label}</span>
    </Link>
  );
}

/**
 * Subtle, consistent underlined forward link with arrow for top-of-section actions.
 */
export function PublicActionLink({
  href,
  label,
  className,
}: {
  href: string;
  label: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-mt-muted underline decoration-mt-line underline-offset-4 transition-colors duration-150 ease-out hover:text-mt-burgundy hover:decoration-mt-burgundy active:scale-[0.98]",
        className,
      )}
    >
      <span>{label}</span>
      <ArrowRight
        className="size-3.5 shrink-0 transition-transform duration-150 ease-out group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  );
}

/**
 * Uniform V26 editorial page heading shared by all public booking pages.
 */
export function PublicPageHeading({
  breadcrumbs,
  eyebrow,
  title,
  description,
  backHref,
  backLabel,
  actions,
  className,
}: {
  breadcrumbs?: BreadcrumbItem[];
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 border-b border-mt-line pb-7 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="max-w-3xl">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <Breadcrumbs items={breadcrumbs} tone="editorial" />
        ) : eyebrow ? (
          <p className="min-h-[18px] text-[11px] leading-[18px] font-semibold tracking-[0.16em] text-mt-rose-ink uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-2 font-heading text-[clamp(30px,4vw,44px)] leading-[1.1] font-medium tracking-[-0.02em] text-mt-ink">
          {title}
        </h1>
        {description ? (
          <p className="mt-2.5 text-[14.5px] leading-relaxed text-mt-muted">
            {description}
          </p>
        ) : null}
      </div>
      {backHref && backLabel ? (
        <div className="flex shrink-0 flex-wrap items-center gap-4">
          <PublicBackLink href={backHref} label={backLabel} />
          {actions}
        </div>
      ) : actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
