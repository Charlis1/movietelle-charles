"use client";

import { useFieldContext } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { isStrictInternationalPhone } from "@/lib/phone";
import { Check } from "lucide-react";

export interface CountryDialOption {
  iso: string;
  label: string;
  dialCode: string;
  placeholder: string;
  maxDigits: number;
  groups: readonly number[];
}

export const COUNTRY_DIAL_OPTIONS: readonly CountryDialOption[] = [
  {
    iso: "PH",
    label: "Philippines",
    dialCode: "+63",
    placeholder: "917 555 0101",
    maxDigits: 10,
    groups: [3, 3, 4],
  },
];

function formatLocalDigits(
  input: string,
  dialCode: string,
  maxDigits: number,
  groups: readonly number[],
): string {
  let digitsOnly = input.replace(/\D/g, "");
  if (dialCode === "+63") {
    if (digitsOnly.startsWith("63") && digitsOnly.length > maxDigits) {
      digitsOnly = digitsOnly.slice(2);
    }
    if (digitsOnly.startsWith("0")) {
      digitsOnly = digitsOnly.slice(1);
    }
  }
  digitsOnly = digitsOnly.slice(0, maxDigits);
  if (!digitsOnly) {
    return "";
  }
  const parts: string[] = [];
  let cursor = 0;
  for (const size of groups) {
    if (cursor >= digitsOnly.length) {
      break;
    }
    parts.push(digitsOnly.slice(cursor, cursor + size));
    cursor += size;
  }
  if (cursor < digitsOnly.length) {
    parts.push(digitsOnly.slice(cursor));
  }
  return parts.join(" ");
}

const SORTED_BY_DIAL_LENGTH = COUNTRY_DIAL_OPTIONS.toSorted(
  (a, b) => b.dialCode.length - a.dialCode.length,
);

function parsePhoneValue(
  raw: string,
  fallbackDialCode: string,
): { dialCode: string; local: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { dialCode: fallbackDialCode, local: "" };
  }
  if (trimmed.startsWith("+")) {
    const matched = SORTED_BY_DIAL_LENGTH.find((option) =>
      trimmed.startsWith(option.dialCode),
    );
    if (matched) {
      return {
        dialCode: matched.dialCode,
        local: trimmed.slice(matched.dialCode.length).trimStart(),
      };
    }
  }
  return { dialCode: fallbackDialCode, local: trimmed };
}

export interface PhoneInputProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  invalid?: boolean;
  disabled?: boolean;
  required?: boolean;
  autoComplete?: string;
  placeholder?: string;
  defaultDialCode?: string;
  className?: string;
  "aria-describedby"?: string;
}

export function PhoneInput({
  id,
  name,
  value,
  onChange,
  onBlur,
  invalid,
  disabled,
  required,
  autoComplete = "tel-national",
  placeholder,
  defaultDialCode = "+63",
  className,
  "aria-describedby": ariaDescribedBy,
}: PhoneInputProps) {
  const field = useFieldContext();
  const isInvalid = invalid ?? field.invalid;
  const selectedDial = defaultDialCode;

  const parsed = parsePhoneValue(value ?? "", selectedDial);
  const activeDial = value?.trim().startsWith("+")
    ? parsed.dialCode
    : selectedDial;
  const activeOption =
    COUNTRY_DIAL_OPTIONS.find((option) => option.dialCode === activeDial) ??
    COUNTRY_DIAL_OPTIONS[0];
  const isValid =
    !isInvalid && Boolean(value?.trim()) && isStrictInternationalPhone(value);

  const describedBy =
    ariaDescribedBy && field.describedBy
      ? `${ariaDescribedBy} ${field.describedBy}`
      : (ariaDescribedBy ?? field.describedBy);

  function handleLocalChange(nextRaw: string) {
    const formatted = formatLocalDigits(
      nextRaw,
      activeDial,
      activeOption.maxDigits,
      activeOption.groups,
    );
    onChange(formatted ? `${activeDial} ${formatted}` : "");
  }

  return (
    <div
      className={cn(
        "flex h-9 w-full overflow-hidden rounded-control border border-line bg-surface transition-colors focus-within:border-secondary focus-within:ring-2 focus-within:ring-secondary/20",
        isInvalid &&
          "border-danger focus-within:border-danger focus-within:ring-danger/15",
        disabled && "cursor-not-allowed bg-canvas text-muted opacity-75",
        className,
      )}
    >
      <span className="flex shrink-0 items-center border-r border-line bg-canvas/60 px-2.5 text-xs font-medium text-ink select-none">
        {activeOption.iso} {activeOption.dialCode}
      </span>
      <input
        id={id}
        name={name}
        type="tel"
        inputMode="tel"
        autoComplete={autoComplete}
        disabled={disabled}
        required={required}
        value={parsed.local}
        placeholder={placeholder ?? activeOption.placeholder}
        onChange={(event) => handleLocalChange(event.target.value)}
        onBlur={onBlur}
        aria-invalid={isInvalid || undefined}
        aria-describedby={describedBy}
        className="h-full min-w-0 flex-1 bg-transparent px-3 text-base text-ink placeholder:text-muted/70 focus:outline-none disabled:cursor-not-allowed sm:text-sm"
      />
      {isValid ? (
        <span
          aria-label="Valid phone number"
          className="flex shrink-0 items-center pr-2.5 text-success"
        >
          <Check className="size-3.5" aria-hidden />
        </span>
      ) : null}
    </div>
  );
}
