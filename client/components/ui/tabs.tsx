"use client";

import { cn } from "@/lib/cn";
import { useRef } from "react";

export interface TabItem {
  value: string;
  label: string;
  count?: number;
}

export function Tabs({
  items,
  value,
  onChange,
  className,
  label,
}: {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  label?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const move = (from: number, to: number) => {
    const next = (to + items.length) % items.length;
    onChange(items[next].value);
    refs.current[next]?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      move(index, index + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      move(index, index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      move(index, 0);
    } else if (event.key === "End") {
      event.preventDefault();
      move(index, items.length - 1);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "flex min-w-0 max-w-full items-center gap-1 overflow-x-auto border-b border-line pb-px scrollbar-none [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {items.map((item, index) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            ref={(element) => {
              refs.current[index] = element;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45",
              active
                ? "border-primary text-primary"
                : "border-transparent text-muted hover:text-ink",
            )}
          >
            {item.label}
            {item.count !== undefined ? (
              <span
                className={cn(
                  "ml-1.5 rounded-full px-1.5 py-0.5 text-[10px]",
                  active
                    ? "bg-primary/10 text-primary"
                    : "bg-canvas text-muted",
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
