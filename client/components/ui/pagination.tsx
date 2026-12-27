"use client";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatNumber } from "@/lib/format";

const DEFAULT_PAGE_SIZES = [10, 15, 25, 50];

function pageItems(page: number, totalPages: number): Array<number | "…"> {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const visible = [1, page - 1, page, page + 1, totalPages].filter(
    (value) => value >= 1 && value <= totalPages,
  );
  const unique = [...new Set(visible)].toSorted((a, b) => a - b);
  const result: Array<number | "…"> = [];

  unique.forEach((value, index) => {
    if (index > 0 && value - unique[index - 1] > 1) {
      result.push("…");
    }
    result.push(value);
  });

  return result;
}

export interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  rangeStart: number;
  rangeEnd: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  label?: string;
  variant?: "default" | "full-bleed";
  className?: string;
}

export function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  rangeStart,
  rangeEnd,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZES,
  label = "Pagination",
  variant = "default",
  className,
}: PaginationProps) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "flex flex-col gap-3 border-t border-line py-3 sm:flex-row sm:items-center sm:justify-between",
        variant === "full-bleed" ? "border-b bg-surface px-6 sm:px-7" : "px-4",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-xs text-muted tabular-nums" aria-live="polite">
          Showing{""}
          <span className="font-medium text-ink">
            {formatNumber(rangeStart)}
          </span>
          {"–"}
          <span className="font-medium text-ink">{formatNumber(rangeEnd)}</span>
          {""}
          of{""}
          <span className="font-medium text-ink">
            {formatNumber(totalItems)}
          </span>
        </p>
        {onPageSizeChange ? (
          <>
            {variant === "full-bleed" ? (
              <span
                className="hidden h-4 w-px bg-line sm:inline-block"
                aria-hidden
              />
            ) : null}
            <label className="flex items-center gap-2 text-xs text-muted">
              <span>Rows per page</span>
              <Select
                value={pageSize}
                onChange={(event) =>
                  onPageSizeChange(Number(event.target.value))
                }
                aria-label="Rows per page"
                className={cn(
                  "w-20 text-base sm:text-xs",
                  variant === "full-bleed" && "h-8 rounded-control",
                )}
              >
                {pageSizeOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </label>
          </>
        ) : null}
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant={variant === "full-bleed" ? "outline" : "ghost"}
          size="icon"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className={
            variant === "full-bleed"
              ? "size-10 rounded-control border-line bg-surface text-ink hover:bg-canvas sm:size-8"
              : undefined
          }
        >
          <ChevronLeft className="size-4" aria-hidden />
        </Button>
        {pageItems(page, totalPages).map((item, index) =>
          item === "…" ? (
            <span
              key={`ellipsis-${index}`}
              className="px-1 text-xs text-muted"
              aria-hidden
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              aria-label={`Page ${item}`}
              aria-current={item === page ? "page" : undefined}
              onClick={() => onPageChange(item)}
              className={cn(
                "flex cursor-pointer items-center justify-center text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45 focus-visible:ring-offset-2",
                variant === "full-bleed"
                  ? cn(
                      "size-10 rounded-control border sm:size-8",
                      item === page
                        ? "border-ink/40 bg-canvas font-semibold text-ink"
                        : "border-line bg-surface text-muted hover:bg-canvas hover:text-ink",
                    )
                  : cn(
                      "size-9 rounded-control",
                      item === page
                        ? "bg-primary/8 text-primary"
                        : "text-muted hover:bg-canvas hover:text-ink",
                    ),
              )}
            >
              {item}
            </button>
          ),
        )}
        <Button
          variant={variant === "full-bleed" ? "outline" : "ghost"}
          size="icon"
          aria-label="Next page"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className={
            variant === "full-bleed"
              ? "size-10 rounded-control border-line bg-surface text-ink hover:bg-canvas sm:size-8"
              : undefined
          }
        >
          <ChevronRight className="size-4" aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
