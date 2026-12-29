"use client";

import { useOverlayFocus } from "@/components/ui/overlay-focus";
import { cn } from "@/lib/cn";
import { X } from "lucide-react";
import { useId, useRef } from "react";
import { createPortal } from "react-dom";

export function Drawer({
  open,
  onClose,
  title,
  titleBadge,
  titleClassName,
  description,
  children,
  footer,
  bodyClassName,
  footerClassName,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  titleBadge?: React.ReactNode;
  titleClassName?: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  bodyClassName?: string;
  footerClassName?: string;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useOverlayFocus(open, onClose, panelRef, closeRef);

  if (!open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-60">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close panel"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-ink/30 backdrop-blur-[2px]"
      />
      <dialog
        ref={panelRef}
        open
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className="absolute inset-y-0 right-0 left-auto m-0 flex h-full max-h-none w-full max-w-130 flex-col border-l border-line bg-surface p-0 shadow-raised"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id={titleId}
                className={cn(
                  "truncate text-ink",
                  titleClassName ??
                    "font-sans text-base font-semibold tracking-[-0.01em]",
                )}
              >
                {title}
              </h2>
              {titleBadge}
            </div>
            {description ? (
              <div
                id={descriptionId}
                className="mt-0.5 break-words text-xs text-muted"
              >
                {description}
              </div>
            ) : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="-mr-1.5 -mt-1 flex size-9 shrink-0 items-center justify-center rounded-control text-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div
          className={cn(
            "min-h-0 flex-1 overscroll-contain scrollbar-thin",
            bodyClassName ?? "overflow-y-auto px-5 py-5",
          )}
        >
          {children}
        </div>
        {footer ? (
          <div
            className={cn(
              "flex shrink-0 flex-wrap items-center gap-2 border-t border-line bg-canvas/45 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]",
              footerClassName,
            )}
          >
            {footer}
          </div>
        ) : null}
      </dialog>
    </div>,
    document.body,
  );
}

export function DrawerSection({
  title,
  action,
  first = false,
  children,
}: {
  title?: string;
  action?: React.ReactNode;
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("px-5 py-4", !first && "border-t border-line")}>
      {title || action ? (
        <div className="mb-2.5 flex items-center justify-between gap-2">
          {title ? (
            <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              {title}
            </h3>
          ) : (
            <span />
          )}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function DrawerLedgerRow({
  label,
  value,
  emphasize = false,
}: {
  label: string;
  value: React.ReactNode;
  emphasize?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-xs">
      <span className="shrink-0 text-muted">{label}</span>
      <span
        className={cn(
          "min-w-0 truncate text-right font-medium",
          emphasize ? "text-warning" : "text-ink",
        )}
      >
        {value}
      </span>
    </div>
  );
}
