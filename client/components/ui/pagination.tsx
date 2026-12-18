"use client";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { ChevronLeft, ChevronRight } from "lucide-react";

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
  className?: string;
}

/** Table/card footer with page navigation, a range summary, and page sizing. */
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
  className,
}: PaginationProps) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "flex flex-col gap-3 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-xs text-muted" aria-live="polite">
          Showing <span className="font-medium text-ink">{rangeStart}</span>
          {"–"}
          <span className="font-medium text-ink">{rangeEnd}</span> of{" "}
          <span className="font-medium text-ink">{totalItems}</span>
        </p>
        {onPageSizeChange ? (
          <label className="flex items-center gap-2 text-xs text-muted">
            <span>Rows per page</span>
            <Select
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              aria-label="Rows per page"
              className="w-20 text-xs"
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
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
                "flex size-9 items-center justify-center rounded-control text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45 focus-visible:ring-offset-2",
                item === page
                  ? "bg-primary/8 text-primary"
                  : "text-muted hover:bg-canvas hover:text-ink",
              )}
            >
              {item}
            </button>
          ),
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next page"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight className="size-4" aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
