import { stepMeta } from "@/components/guest/registration-schema";
import { cn } from "@/lib/cn";
import { Check } from "lucide-react";

export function Stepper({
  current,
  onSelect,
}: {
  current: number;
  onSelect?: (step: number) => void;
}) {
  return (
    <ol
      className="flex items-start justify-between gap-1"
      aria-label="Registration progress"
    >
      {stepMeta.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li
            key={step.label}
            className="flex min-w-0 flex-1 flex-col items-center"
          >
            <div className="flex w-full items-center">
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors",
                  done && "border-primary bg-primary text-white",
                  active && "border-primary bg-primary/10 text-primary",
                  !done && !active && "border-line bg-surface text-muted",
                )}
                aria-current={active ? "step" : undefined}
              >
                {done ? (
                  <Check className="size-3.5" strokeWidth={3} aria-hidden />
                ) : (
                  index + 1
                )}
              </span>
              {index < stepMeta.length - 1 ? (
                <span
                  className={cn("h-px flex-1", done ? "bg-primary" : "bg-line")}
                  aria-hidden
                />
              ) : null}
            </div>
            {onSelect && done ? (
              <button
                type="button"
                onClick={() => onSelect(index)}
                className="mt-2 max-w-full truncate text-[10px] font-medium text-primary hover:underline sm:text-[11px]"
              >
                {step.label}
              </button>
            ) : (
              <span
                className={cn(
                  "mt-2 max-w-full truncate text-center text-[10px] sm:text-[11px]",
                  active ? "font-semibold text-ink" : "text-muted",
                )}
              >
                {step.label}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
