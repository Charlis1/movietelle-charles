import { cn } from "@/lib/cn";

const widths = {
  narrow: "max-w-3xl",
  compact: "max-w-4xl",
  default: "max-w-5xl",
  wide: "max-w-6xl",
} as const;

export type GuestContainerWidth = keyof typeof widths;

export function GuestContainer({
  children,
  width = "default",
  className,
  padding = true,
}: {
  children: React.ReactNode;
  width?: GuestContainerWidth;
  className?: string;
  padding?: boolean;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-5 sm:px-8",
        widths[width],
        padding && "py-10 sm:py-14",
        className,
      )}
    >
      {children}
    </div>
  );
}
