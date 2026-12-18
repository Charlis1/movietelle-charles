"use client";

import { cn } from "@/lib/cn";

export interface RadioProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  description?: React.ReactNode;
}

export function Radio({
  label,
  description,
  className,
  id,
  ...props
}: RadioProps) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex cursor-pointer items-start gap-2.5 text-sm text-ink",
        className,
      )}
    >
      <input
        id={id}
        type="radio"
        className="mt-0.5 size-4 shrink-0 accent-primary"
        {...props}
      />
      <span className="min-w-0">
        <span className="block font-medium">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-xs leading-5 text-muted">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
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
