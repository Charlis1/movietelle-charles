import { cn } from "@/lib/cn";

const widths = {
  narrow: "max-w-3xl",
  compact: "max-w-4xl",
  default: "max-w-5xl",
  wide: "max-w-6xl",
  full: "max-w-7xl",
} as const;

export type PublicContainerWidth = keyof typeof widths;

/**
 * Shared horizontal shell for public booking pages. Keeps page gutters,
 * maximum widths, and vertical rhythm consistent across the booking journey.
 * Default top padding (pt-20) clears the fixed public header pill, which
 * would otherwise cover the page heading/eyebrow on narrow viewports.
 */
export function PublicContainer({
  children,
  width = "full",
  className,
  padding = true,
}: {
  children: React.ReactNode;
  width?: PublicContainerWidth;
  className?: string;
  padding?: boolean;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-5 sm:px-8",
        widths[width],
        padding && "pt-20 pb-10",
        className,
      )}
    >
      {children}
    </div>
  );
}
