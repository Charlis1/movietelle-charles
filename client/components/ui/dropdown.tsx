"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { Check, ChevronDown } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

export interface DropdownItem {
  label: string;
  onSelect: () => void;
  icon?: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  tone?: "default" | "primary" | "danger";
}

const VIEWPORT_MARGIN = 8;
const MENU_GAP = 6;
const MAX_MENU_HEIGHT = 288;

export function DropdownMenu({
  items,
  label,
  ariaLabel,
  icon,
  variant = "secondary",
  size = "sm",
  align = "right",
  side = "bottom",
  matchTriggerWidth = false,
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
  matchTriggerWidth?: boolean;
  menuClassName?: string;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  const focusTrigger = useCallback(() => {
    containerRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, []);

  const updatePosition = useCallback(() => {
    const triggerEl =
      containerRef.current?.querySelector<HTMLButtonElement>("button") ??
      containerRef.current;
    const menuEl = menuRef.current;
    if (!triggerEl || !menuEl) {
      return;
    }

    const triggerRect = triggerEl.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    if (
      triggerRect.bottom < 0 ||
      triggerRect.top > viewportHeight ||
      triggerRect.right < 0 ||
      triggerRect.left > viewportWidth
    ) {
      setOpen(false);
      return;
    }

    const maxAllowedWidth = Math.max(0, viewportWidth - VIEWPORT_MARGIN * 2);
    const widthValue = matchTriggerWidth
      ? Math.min(triggerRect.width, maxAllowedWidth)
      : undefined;

    if (widthValue !== undefined) {
      menuEl.style.width = `${widthValue}px`;
    } else {
      menuEl.style.width = "";
    }

    const measuredWidth =
      widthValue ?? Math.min(menuEl.offsetWidth || 180, maxAllowedWidth);

    const preferredLeft =
      align === "right" ? triggerRect.right - measuredWidth : triggerRect.left;
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(preferredLeft, viewportWidth - VIEWPORT_MARGIN - measuredWidth),
    );

    const spaceBelow = Math.max(
      0,
      viewportHeight - triggerRect.bottom - MENU_GAP - VIEWPORT_MARGIN,
    );
    const spaceAbove = Math.max(
      0,
      triggerRect.top - MENU_GAP - VIEWPORT_MARGIN,
    );

    const naturalHeight = Math.min(menuEl.scrollHeight || 0, MAX_MENU_HEIGHT);
    const flipThreshold = Math.min(naturalHeight || 160, 200);

    let resolvedSide = side;
    if (
      side === "bottom" &&
      spaceBelow < flipThreshold &&
      spaceAbove > spaceBelow
    ) {
      resolvedSide = "top";
    } else if (
      side === "top" &&
      spaceAbove < flipThreshold &&
      spaceBelow > spaceAbove
    ) {
      resolvedSide = "bottom";
    }

    const availableVertical =
      resolvedSide === "bottom" ? spaceBelow : spaceAbove;
    const maxHeight = Math.max(
      96,
      Math.min(MAX_MENU_HEIGHT, availableVertical),
    );

    menuEl.style.left = `${left}px`;
    menuEl.style.maxHeight = `${maxHeight}px`;
    if (resolvedSide === "bottom") {
      menuEl.style.top = `${triggerRect.bottom + MENU_GAP}px`;
      menuEl.style.bottom = "";
    } else {
      menuEl.style.bottom = `${viewportHeight - triggerRect.top + MENU_GAP}px`;
      menuEl.style.top = "";
    }
    menuEl.style.visibility = "visible";
  }, [align, matchTriggerWidth, side]);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) {
      return;
    }
    itemRefs.current
      .find((element) => element && !element.disabled)
      ?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !containerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        focusTrigger();
      } else if (event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        focusTrigger();
      }
    };
    const onScroll = (event: Event) => {
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) {
        return;
      }
      updatePosition();
    };
    const onResize = () => {
      updatePosition();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onResize);
    };
  }, [open, focusTrigger, updatePosition]);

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
        {icon || label ? (
          <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
            {icon ? <span className="shrink-0">{icon}</span> : null}
            {label ? <span className="min-w-0 truncate">{label}</span> : null}
          </span>
        ) : null}
        {icon && !label ? null : (
          <ChevronDown
            className={cn(
              "size-3.5 shrink-0 opacity-60 transition-transform duration-150",
              open && "rotate-180",
            )}
            aria-hidden
          />
        )}
      </Button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-orientation="vertical"
              style={{ visibility: "hidden", top: 0, left: 0 }}
              className={cn(
                "fixed z-70 max-w-[min(20rem,calc(100vw-1rem))] overflow-y-auto overscroll-contain rounded-control border border-line bg-surface p-1 shadow-raised scrollbar-thin",
                !matchTriggerWidth && "min-w-45",
                menuClassName,
              )}
            >
              {items.map((item, index) => (
                <div key={`${item.label}-${index}`}>
                  {item.dividerBefore ? (
                    <hr className="my-1 border-0 border-t border-line" />
                  ) : null}
                  <button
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
                      "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45",
                      "hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40",
                      item.active
                        ? "bg-primary/6 font-medium text-primary"
                        : item.tone === "danger"
                          ? "text-danger"
                          : item.tone === "primary"
                            ? "font-medium text-primary"
                            : "text-ink",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2 truncate">
                      {item.icon ? (
                        <span className="shrink-0">{item.icon}</span>
                      ) : null}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.active ? (
                      <Check
                        className="size-3.5 shrink-0 text-primary"
                        aria-hidden
                      />
                    ) : null}
                  </button>
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
