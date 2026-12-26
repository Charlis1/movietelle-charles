"use client";

import { useOverlayFocus } from "@/components/ui/overlay-focus";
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
  const closeRef = useRef<HTMLButtonElement>(null);
  useOverlayFocus(open, onClose, panelRef, closeRef);

  if (!open) {
    return null;
  }

  return (
    <dialog
      open
      aria-modal="true"
      aria-label="Navigation"
      className="fixed inset-0 z-50 m-0 block h-full w-full max-w-none max-h-none border-0 bg-transparent p-0 lg:hidden"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close navigation"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-ink/35 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        className="absolute inset-y-0 left-0 flex w-60 max-w-[85vw] border-r border-line shadow-raised"
      >
        <AdminSidebar
          className="w-full"
          onClose={onClose}
          closeButtonRef={closeRef}
          onNavigate={onClose}
        />
      </div>
    </dialog>
  );
}
