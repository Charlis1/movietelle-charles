"use client";

import { cn } from "@/lib/cn";
import { Check } from "lucide-react";
import { useCallback, useId, useState } from "react";

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: string;
  description?: string;
}

export function Checkbox({
  label,
  description,
  className,
  ...props
}: CheckboxProps) {
  const generatedId = useId();
  const id = props.id ?? generatedId;

  return (
    <label
      htmlFor={id}
      className={cn(
        "flex cursor-pointer items-start gap-2.5 rounded-control text-sm text-ink",
        className,
      )}
    >
      <input id={id} type="checkbox" className="peer sr-only" {...props} />
      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border border-line bg-surface text-transparent transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-secondary/40 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50">
        <Check className="size-3" strokeWidth={3} aria-hidden />
      </span>
      {label || description ? (
        <span className="min-w-0">
          {label ? <span className="block font-medium">{label}</span> : null}
          {description ? (
            <span className="mt-0.5 block text-xs leading-5 text-muted">
              {description}
            </span>
          ) : null}
        </span>
      ) : null}
    </label>
  );
}

export interface SwitchProps
  extends Omit<React.ComponentPropsWithRef<"input">, "type"> {
  label?: string;
  description?: string;
}

export function Switch({
  label,
  description,
  className,
  ref,
  checked,
  defaultChecked,
  onChange,
  ...props
}: SwitchProps) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  const [isChecked, setIsChecked] = useState(
    Boolean(checked ?? defaultChecked),
  );

  const resolvedChecked = checked !== undefined ? checked : isChecked;

  const setRefs = useCallback(
    (element: HTMLInputElement | null) => {
      if (typeof ref === "function") {
        ref(element);
      } else if (ref) {
        ref.current = element;
      }
      // React Hook Form sets the initial checkbox state through its ref, so
      // read the DOM after forwarding it to keep aria-checked in sync.
      if (element) {
        setIsChecked(element.checked);
      }
    },
    [ref],
  );

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setIsChecked(event.target.checked);
    onChange?.(event);
  };

  return (
    <label
      htmlFor={id}
      className={cn(
        "flex cursor-pointer items-center justify-between gap-6",
        className,
      )}
    >
      <span className="min-w-0">
        {label ? (
          <span className="block text-sm font-medium text-ink">{label}</span>
        ) : null}
        {description ? (
          <span className="mt-0.5 block text-xs leading-5 text-muted">
            {description}
          </span>
        ) : null}
      </span>
      <span className="relative inline-flex shrink-0">
        <input
          {...props}
          id={id}
          ref={setRefs}
          type="checkbox"
          role="switch"
          aria-checked={resolvedChecked}
          checked={checked}
          defaultChecked={defaultChecked}
          onChange={handleChange}
          className="peer sr-only disabled:cursor-not-allowed"
        />
        <span className="h-5 w-9 rounded-full bg-line transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-secondary/40 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50" />
        <span className="absolute top-0.5 left-0.5 size-4 rounded-full bg-surface shadow-subtle transition-transform peer-checked:translate-x-4 peer-disabled:opacity-50" />
      </span>
    </label>
  );
}
