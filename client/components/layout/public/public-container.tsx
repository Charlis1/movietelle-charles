import { cn } from "@/lib/cn";

const widths = {
  narrow: "max-w-3xl",
  compact: "max-w-4xl",
  default: "max-w-5xl",
  wide: "max-w-6xl",
  full: "max-w-7xl",
} as const;

export type PublicContainerWidth = keyof typeof widths;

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
        padding && "pb-10",
        className,
      )}
    >
      {children}
    </div>
  );
}
