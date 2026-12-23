"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/cn";

export interface CustomSelectOption {
  value: string;
  label: string;
}

export function CustomSelect({
  id,
  value,
  onChange,
  options,
  placeholder = "Select an option",
  ariaLabel,
  searchable = false,
  searchPlaceholder = "Search…",
  className,
  buttonClassName,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  className?: string;
  buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selected = options.find((opt) => opt.value === value);
  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, query, searchable]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const updatePosition = () => {
      if (!rootRef.current) return;
      const rect = rootRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setDropUp(spaceBelow < 260 && rect.top > spaceBelow);
      setAlignRight(
        rect.left + Math.max(rect.width, 200) > window.innerWidth - 16,
      );
    };
    updatePosition();
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("resize", updatePosition, { passive: true });
    window.addEventListener("scroll", updatePosition, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition);
    };
  }, [open]);

  function toggle() {
    if (!open && rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setDropUp(spaceBelow < 260 && rect.top > spaceBelow);
      setAlignRight(
        rect.left + Math.max(rect.width, 200) > window.innerWidth - 16,
      );
      setQuery("");
    }
    setOpen((prev) => !prev);
  }

  return (
    <div ref={rootRef} className={cn("mt-cselect relative", className)}>
      <button
        id={id}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={toggle}
        className={cn(
          "flex h-[42px] w-full items-center justify-between gap-2 rounded-[10px] border border-mt-line bg-mt-surface px-3.5 text-left text-[13.5px] font-medium text-mt-ink transition-colors hover:border-mt-ink/40 focus-visible:outline-2 focus-visible:outline-mt-burgundy",
          buttonClassName,
        )}
      >
        <span className="truncate">
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-mt-muted transition-transform duration-200",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          id={listId}
          className={cn(
            "absolute z-50 min-w-full max-w-[min(320px,calc(100vw-24px))] rounded-[12px] border border-mt-line bg-mt-surface p-1.5 shadow-[0_14px_38px_rgba(28,23,23,0.12)]",
            alignRight ? "right-0" : "left-0",
            dropUp ? "bottom-[calc(100%+6px)]" : "top-[calc(100%+6px)]",
          )}
        >
          {searchable ? (
            <div className="relative mb-1.5">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-mt-muted"
                aria-hidden
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-8 w-full rounded-[8px] border border-mt-line bg-mt-bg pr-2.5 pl-8 text-[12.5px] text-mt-ink outline-none placeholder:text-mt-muted focus:border-mt-burgundy"
              />
            </div>
          ) : null}
          <ul className="max-h-56 space-y-[2px] overflow-y-auto">
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-2 text-[12.5px] text-mt-muted">
                No matches
              </li>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <li key={opt.value}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-left text-[13px] transition-colors",
                        isSelected
                          ? "bg-mt-rose-soft font-semibold text-mt-burgundy"
                          : "text-mt-ink hover:bg-mt-bg-alt",
                      )}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected ? (
                        <Check
                          className="size-3.5 shrink-0 text-mt-burgundy"
                          aria-hidden
                        />
                      ) : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
