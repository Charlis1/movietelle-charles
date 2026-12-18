import { cn } from "@/lib/cn";

export function GuestPageHeading({
  eyebrow,
  title,
  description,
  className,
}: {
  eyebrow: string;
  title: string;
  description: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-8 text-center", className)}>
      <p className="mb-3 text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
        {eyebrow}
      </p>
      <h1 className="text-balance text-3xl font-semibold tracking-[-0.04em] text-ink sm:text-4xl">
        {title}
      </h1>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-muted">
        {description}
      </p>
    </div>
  );
}
