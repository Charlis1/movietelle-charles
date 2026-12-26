"use client";

import { cn } from "@/lib/cn";
import { CircleAlert } from "lucide-react";
import { createContext, useContext, useId } from "react";

interface FieldContextValue {
  describedBy?: string;
  invalid?: boolean;
}

const FieldContext = createContext<FieldContextValue>({});

export function useFieldContext() {
  return useContext(FieldContext);
}

interface FieldProps {
  label?: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  className,
  children,
}: FieldProps) {
  const generatedId = useId();
  const baseId = htmlFor ?? generatedId;
  const errorId = error ? `${baseId}-error` : undefined;
  const hintId = !error && hint ? `${baseId}-hint` : undefined;
  const describedBy = errorId ?? hintId;

  return (
    <FieldContext.Provider value={{ describedBy, invalid: Boolean(error) }}>
      <div className={cn("flex flex-col gap-1.5", className)}>
        {label ? (
          <label htmlFor={htmlFor} className="text-xs font-medium text-ink">
            {label}
            {required ? <span className="ml-0.5 text-danger">*</span> : null}
          </label>
        ) : null}
        {children}
        {error ? (
          <p
            id={errorId}
            role="alert"
            className="flex items-start gap-1 text-xs leading-5 text-danger"
          >
            <CircleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs leading-5 text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}
