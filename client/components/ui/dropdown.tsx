"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

export interface DropdownItem {
  label: string;
  onSelect: () => void;
  icon?: React.ReactNode;
  disabled?: boolean;
  tone?: "default" | "danger";
}

export function DropdownMenu({
  items,
  label,
  ariaLabel,
  icon,
  variant = "secondary",
  size = "sm",
  align = "right",
  side = "bottom",
  menuClassName,
  triggerClassName,
}: {
  items: DropdownItem[];
  label?: React.ReactNode;
  ariaLabel?: string;
  icon?: React.ReactNode;
  variant?: "secondary" | "ghost" | "outline";
  size?: "sm" | "md" | "icon";
  align?: "left" | "right";
  side?: "top" | "bottom";
  menuClassName?: string;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  const focusTrigger = useCallback(() => {
    containerRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    itemRefs.current.find((element) => element && !element.disabled)?.focus();

    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        focusTrigger();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, focusTrigger]);

  const move = (start: number, delta: number) => {
    if (items.length === 0) {
      return;
    }
    let next = start;
    for (let step = 0; step < items.length; step += 1) {
      next = (next + delta + items.length) % items.length;
      if (!items[next].disabled) {
        break;
      }
    }
    setActiveIndex(next);
    itemRefs.current[next]?.focus();
  };

  const onItemKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(index, 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(index, -1);
    } else if (event.key === "Home") {
      event.preventDefault();
      move(-1, 1);
    } else if (event.key === "End") {
      event.preventDefault();
      move(items.length, -1);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <Button
        variant={variant}
        size={size}
        className={triggerClassName}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setActiveIndex(
            Math.max(
              0,
              items.findIndex((item) => !item.disabled),
            ),
          );
          setOpen((current) => !current);
        }}
      >
        {icon}
        {label}
        {icon && !label ? null : (
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
        )}
      </Button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-orientation="vertical"
          className={cn(
            "absolute z-40 min-w-45 overflow-hidden rounded-control border border-line bg-surface p-1 shadow-raised",
            side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
            align === "right" ? "right-0" : "left-0",
            menuClassName,
          )}
        >
          {items.map((item, index) => (
            <button
              key={`${item.label}-${index}`}
              ref={(element) => {
                itemRefs.current[index] = element;
              }}
              type="button"
              role="menuitem"
              tabIndex={index === activeIndex ? 0 : -1}
              disabled={item.disabled}
              onClick={() => {
                item.onSelect();
                setOpen(false);
                focusTrigger();
              }}
              onKeyDown={(event) => onItemKeyDown(event, index)}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45",
                "hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40",
                item.tone === "danger" ? "text-danger" : "text-ink",
              )}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
