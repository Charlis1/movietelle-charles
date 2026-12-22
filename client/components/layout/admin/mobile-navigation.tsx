"use client";

import { useOverlayFocus } from "@/components/ui/overlay-focus";
import { X } from "lucide-react";
import { useRef } from "react";
import { AdminSidebar } from "./admin-sidebar";

export function MobileNavigation({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlayFocus(open, onClose, panelRef);

  if (!open) {
    return null;
  }

  return (
    <dialog
      open
      aria-modal="true"
      aria-label="Navigation"
      className="fixed inset-0 z-50 m-0 block h-full w-full max-w-none max-h-none lg:hidden"
    >
      <button
        type="button"
        aria-label="Close navigation"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-ink/35 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        className="absolute inset-y-0 left-0 flex w-64 max-w-[85vw] border-r border-line shadow-raised"
      >
        <AdminSidebar className="w-full" onNavigate={onClose} />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="absolute top-4 right-3 rounded-md p-1.5 text-muted hover:bg-canvas"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </dialog>
  );
}
