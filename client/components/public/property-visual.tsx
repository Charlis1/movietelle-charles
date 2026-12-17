import { cn } from "@/lib/cn";

/**
 * Shared illustrated backdrop used wherever a property or room photo is not
 * available yet. Keeps the gradient treatment identical across property cards,
 * room cards, galleries, and checkout summaries.
 */
export function PropertyBackdrop({
  accent,
  angle = 140,
  className,
  children,
}: {
  accent: string;
  angle?: number;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn("relative overflow-hidden", className)}
      style={{
        backgroundImage: `linear-gradient(${angle}deg, ${accent} 0%, var(--mt-rose-deep) 62%, var(--mt-ink) 100%)`,
      }}
    >
      <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_20%_20%,white_0,transparent_38%),radial-gradient(circle_at_82%_78%,white_0,transparent_42%)]" />
      {children}
    </div>
  );
}
