"use client";

export function ArchitecturalMenuTrigger({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      id="mobileMenuBtn"
      type="button"
      className="mobile-menu-btn"
      aria-label={open ? "Close menu" : "Open menu"}
      aria-expanded={open}
      aria-controls="mtFullMenu"
      onClick={onToggle}
    >
      <span className="mt-burger" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
    </button>
  );
}
