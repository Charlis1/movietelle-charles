"use client";

import { useFieldContext } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { Check, ChevronDown, Search } from "lucide-react";

const controlBase =
  "w-full rounded-control border border-line bg-surface px-3 text-base sm:text-sm text-ink placeholder:text-muted/70 transition-colors focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20 disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted";

function mergeDescribedBy(
  explicit?: string,
  fromField?: string,
): string | undefined {
  if (explicit && fromField) {
    return `${explicit} ${fromField}`;
  }
  return explicit ?? fromField;
}

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  valid?: boolean;
}

export function Input({
  invalid,
  valid,
  className,
  "aria-describedby": ariaDescribedBy,
  ...props
}: InputProps) {
  const field = useFieldContext();
  const isInvalid = invalid ?? field.invalid;
  const showValid = Boolean(valid) && !isInvalid;

  const inputEl = (
    <input
      className={cn(
        controlBase,
        "h-9",
        showValid && "pr-8",
        isInvalid && "border-danger focus:border-danger focus:ring-danger/15",
        className,
      )}
      aria-invalid={isInvalid || undefined}
      aria-describedby={mergeDescribedBy(ariaDescribedBy, field.describedBy)}
      {...props}
    />
  );

  if (!showValid) {
    return inputEl;
  }

  return (
    <div className="relative">
      {inputEl}
      <Check
        className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-success"
        aria-hidden
      />
    </div>
  );
}

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export function Textarea({
  invalid,
  className,
  "aria-describedby": ariaDescribedBy,
  ...props
}: TextareaProps) {
  const field = useFieldContext();
  const isInvalid = invalid ?? field.invalid;

  return (
    <textarea
      className={cn(
        controlBase,
        "min-h-24 resize-y py-2 leading-6",
        isInvalid && "border-danger focus:border-danger focus:ring-danger/15",
        className,
      )}
      aria-invalid={isInvalid || undefined}
      aria-describedby={mergeDescribedBy(ariaDescribedBy, field.describedBy)}
      {...props}
    />
  );
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
  placeholder?: string;
}

export function Select({
  invalid,
  className,
  children,
  placeholder,
  "aria-describedby": ariaDescribedBy,
  ...props
}: SelectProps) {
  const field = useFieldContext();
  const isInvalid = invalid ?? field.invalid;

  return (
    <div className="relative">
      <select
        className={cn(
          controlBase,
          "h-9 appearance-none pr-9",
          isInvalid && "border-danger focus:border-danger focus:ring-danger/15",
          className,
        )}
        aria-invalid={isInvalid || undefined}
        aria-describedby={mergeDescribedBy(ariaDescribedBy, field.describedBy)}
        {...props}
      >
        {placeholder ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-muted"
        aria-hidden
      />
    </div>
  );
}

export function SearchInput({
  className,
  inputClassName,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  inputClassName?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted"
        aria-hidden
      />
      <Input
        type="search"
        className={cn("pl-9", inputClassName)}
        aria-label="Search"
        {...props}
      />
    </div>
  );
}
