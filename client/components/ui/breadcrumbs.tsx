import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumbs({
  items,
  tone = "editorial",
  className,
}: {
  items: BreadcrumbItem[];
  tone?: "editorial" | "workspace";
  className?: string;
}) {
  if (items.length === 0) return null;

  const isEditorial = tone === "editorial";

  return (
    <nav
      aria-label="Breadcrumb"
      className={cn(
        "flex flex-wrap items-center gap-1.5 leading-none",
        isEditorial
          ? "min-h-[18px] text-[11px] leading-[18px] font-semibold tracking-[0.16em] text-mt-rose-ink/75 uppercase"
          : "mb-4 text-[12px] text-muted",
        className,
      )}
    >
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li
              key={`${item.label}-${idx}`}
              className="inline-flex items-center gap-1.5"
            >
              {idx > 0 ? (
                <ChevronRight
                  className={cn(
                    "size-3 shrink-0",
                    isEditorial ? "text-mt-rose-ink/55" : "opacity-55",
                  )}
                  aria-hidden
                />
              ) : null}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className={cn(
                    "cursor-pointer transition-colors underline-offset-4 hover:underline",
                    isEditorial
                      ? "font-semibold text-mt-rose-ink/75 hover:text-mt-burgundy"
                      : "font-medium hover:text-ink",
                  )}
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={cn(
                    "font-semibold",
                    isEditorial ? "text-mt-rose-ink" : "text-ink",
                  )}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
