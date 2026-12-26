"use client";

import { cn } from "@/lib/cn";
import { useRef } from "react";

export interface FilterTabItem {
  value: string;
  label: string;
  count?: number;
}

export function FilterToolbar({
  tabs,
  value,
  onChange,
  tabListLabel = "Filter items",
  children,
  className,
}: {
  tabs: FilterTabItem[];
  value: string;
  onChange: (value: string) => void;
  tabListLabel?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (tabs.length === 0) {
      return;
    }
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      onChange(tabs[nextIndex].value);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-2 border-b border-line bg-surface px-6 sm:px-7 lg:flex-row lg:items-center",
        className,
      )}
    >
      <div
        role="tablist"
        aria-label={tabListLabel}
        className="flex min-w-0 items-center gap-6 overflow-x-auto overflow-y-hidden border-b border-line/60 scrollbar-thin lg:border-b-0"
      >
        {tabs.map((tab, index) => {
          const active = tab.value === value;
          return (
            <button
              key={tab.value}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(tab.value)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                "relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 py-3.5 text-xs whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45",
                "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:transition-colors",
                active
                  ? "font-semibold text-ink after:bg-primary"
                  : "font-normal text-muted hover:text-ink after:bg-transparent",
              )}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined ? (
                <span className="font-mono text-[11px] font-normal text-muted tabular-nums">
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {children ? (
        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 pb-2.5 lg:w-auto lg:py-2">
          {children}
        </div>
      ) : null}
    </div>
  );
}
