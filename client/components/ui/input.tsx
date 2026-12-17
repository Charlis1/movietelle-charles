import { ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/cn";

const controlBase =
  "w-full rounded-control border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted/70 transition-colors focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20 disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export function Input({ invalid, className, ...props }: InputProps) {
  return (
    <input
      className={cn(
        controlBase,
        "h-9",
        invalid && "border-danger focus:border-danger focus:ring-danger/15",
        className,
      )}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
}

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export function Textarea({ invalid, className, ...props }: TextareaProps) {
  return (
    <textarea
      className={cn(
        controlBase,
        "min-h-24 resize-y py-2 leading-6",
        invalid && "border-danger focus:border-danger focus:ring-danger/15",
        className,
      )}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
  placeholder?: string;
  iconClassName?: string;
}

export function Select({
  invalid,
  className,
  children,
  placeholder,
  iconClassName,
  ...props
}: SelectProps) {
  return (
    <div className="relative">
      <select
        className={cn(
          controlBase,
          "h-9 appearance-none pr-9",
          invalid && "border-danger focus:border-danger focus:ring-danger/15",
          className,
        )}
        aria-invalid={invalid || undefined}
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
        className={cn(
          "pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-muted",
          iconClassName,
        )}
        aria-hidden
      />
    </div>
  );
}

export function SearchInput({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={cn("relative", className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted"
        aria-hidden
      />
      <Input type="search" className="pl-9" aria-label="Search" {...props} />
    </div>
  );
}
