"use client";

import { cn } from "@/lib/cn";
import { Minus, Plus } from "lucide-react";

export interface NumberStepperProps {
  id?: string;
  label: string;
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onChange: (next: number) => void;
  className?: string;
}

export function NumberStepper({
  id,
  label,
  value,
  min = 0,
  max = 20,
  disabled,
  onChange,
  className,
}: NumberStepperProps) {
  const safeValue = Number.isFinite(value) ? value : min;
  const canDecrement = !disabled && safeValue > min;
  const canIncrement = !disabled && safeValue < max;

  return (
    <div
      id={id}
      className={cn(
        "flex h-9 w-full items-center justify-between rounded-control border border-line bg-surface px-2",
        disabled && "bg-canvas opacity-75",
        className,
      )}
    >
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={!canDecrement}
        onClick={() => onChange(Math.max(min, safeValue - 1))}
        className="flex size-6 items-center justify-center rounded-full border border-line text-ink transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="size-3" aria-hidden />
      </button>
      <span className="min-w-8 text-center text-sm font-medium tabular-nums text-ink">
        {safeValue}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        disabled={!canIncrement}
        onClick={() => onChange(Math.min(max, safeValue + 1))}
        className="flex size-6 items-center justify-center rounded-full border border-line text-ink transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="size-3" aria-hidden />
      </button>
    </div>
  );
}
