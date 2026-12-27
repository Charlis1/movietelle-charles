"use client";

import { cn } from "@/lib/cn";

export interface RadioProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  description?: React.ReactNode;
}

export function RadioCard({
  selected,
  label,
  description,
  icon,
  className,
  inputClassName,
  ...props
}: RadioProps & {
  selected: boolean;
  icon?: React.ReactNode;
  inputClassName?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer flex-col gap-2 rounded-card border p-4 transition-colors",
        selected
          ? "border-primary bg-primary/5"
          : "border-line hover:bg-canvas",
        props.disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-ink">
          <input
            type="radio"
            className={cn("accent-primary", inputClassName)}
            {...props}
          />
          {label}
        </span>
        {icon}
      </span>
      {description ? (
        <span className="text-xs leading-5 text-muted">{description}</span>
      ) : null}
    </label>
  );
}
