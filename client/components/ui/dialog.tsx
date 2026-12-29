"use client";

import { useOverlayFocus } from "@/components/ui/overlay-focus";
import { cn } from "@/lib/cn";
import { X } from "lucide-react";
import { useId, useRef } from "react";
import { createPortal } from "react-dom";

export function Dialog({
  open,
  onClose,
  title,
  description,
  headerMeta,
  children,
  footer,
  size = "md",
  panelClassName,
  titleClassName,
  bodyClassName,
  footerClassName,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  headerMeta?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  panelClassName?: string;
  titleClassName?: string;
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

  const widths = {
    sm: "max-w-md",
    md: "max-w-xl",
    lg: "max-w-3xl",
    xl: "max-w-4xl",
  };

  return createPortal(
    <div className="fixed inset-0 z-60 flex items-center justify-center p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-ink/35 backdrop-blur-[2px]"
      />
      <dialog
        ref={panelRef}
        open
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          "relative m-0 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-card border border-line bg-surface p-0 shadow-raised",
          widths[size],
          panelClassName,
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2
                id={titleId}
                className={cn(
                  "break-words text-ink",
                  titleClassName ?? "font-sans text-base font-semibold",
                )}
              >
                {title}
              </h2>
              {headerMeta}
            </div>
            {description ? (
              <p
                id={descriptionId}
                className="mt-1 break-words text-xs leading-5 text-muted"
              >
                {description}
              </p>
            ) : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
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
              "flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/40 px-5 py-3.5",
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
