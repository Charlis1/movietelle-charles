import { cn } from "@/lib/cn";

export function Tooltip({
  label,
  children,
  side = "top",
  className,
}: {
  label: string;
  children: React.ReactNode;
  side?: "top" | "bottom" | "right";
  className?: string;
}) {
  return (
    <span className={cn("group/tooltip relative inline-flex", className)}>
      <span className="inline-flex rounded-control focus-visible:outline-none group-has-[:focus-visible]/tooltip:ring-2 group-has-[:focus-visible]/tooltip:ring-secondary/40">
        {children}
      </span>
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute z-50 w-max max-w-56 rounded-md bg-ink px-2 py-1 text-[11px] leading-4 text-white opacity-0 invisible shadow-subtle transition-opacity group-hover/tooltip:visible group-hover/tooltip:opacity-100 group-has-[:focus-visible]/tooltip:visible group-has-[:focus-visible]/tooltip:opacity-100",
          side === "top" && "bottom-full left-1/2 mb-2 -translate-x-1/2",
          side === "bottom" && "top-full left-1/2 mt-2 -translate-x-1/2",
          side === "right" && "top-1/2 left-full ml-2 -translate-y-1/2",
        )}
      >
        {label}
      </span>
    </span>
  );
}
