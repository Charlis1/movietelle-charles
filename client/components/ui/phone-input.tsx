"use client";

import { useFieldContext } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { isStrictInternationalPhone } from "@/lib/phone";
import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";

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
  {
    iso: "US",
    label: "United States / Canada",
    dialCode: "+1",
    placeholder: "415 555 0199",
    maxDigits: 10,
    groups: [3, 3, 4],
  },
  {
    iso: "SG",
    label: "Singapore",
    dialCode: "+65",
    placeholder: "9123 4567",
    maxDigits: 8,
    groups: [4, 4],
  },
  {
    iso: "JP",
    label: "Japan",
    dialCode: "+81",
    placeholder: "90 1234 5678",
    maxDigits: 10,
    groups: [2, 4, 4],
  },
  {
    iso: "KR",
    label: "South Korea",
    dialCode: "+82",
    placeholder: "10 1234 5678",
    maxDigits: 10,
    groups: [2, 4, 4],
  },
  {
    iso: "AU",
    label: "Australia",
    dialCode: "+61",
    placeholder: "412 345 678",
    maxDigits: 9,
    groups: [3, 3, 3],
  },
  {
    iso: "GB",
    label: "United Kingdom",
    dialCode: "+44",
    placeholder: "7700 900123",
    maxDigits: 10,
    groups: [4, 6],
  },
  {
    iso: "HK",
    label: "Hong Kong",
    dialCode: "+852",
    placeholder: "9123 4567",
    maxDigits: 8,
    groups: [4, 4],
  },
  {
    iso: "TW",
    label: "Taiwan",
    dialCode: "+886",
    placeholder: "912 345 678",
    maxDigits: 9,
    groups: [3, 3, 3],
  },
  {
    iso: "MY",
    label: "Malaysia",
    dialCode: "+60",
    placeholder: "12 345 6789",
    maxDigits: 10,
    groups: [2, 3, 5],
  },
  {
    iso: "TH",
    label: "Thailand",
    dialCode: "+66",
    placeholder: "81 234 5678",
    maxDigits: 9,
    groups: [2, 3, 4],
  },
  {
    iso: "ID",
    label: "Indonesia",
    dialCode: "+62",
    placeholder: "812 3456 7890",
    maxDigits: 11,
    groups: [3, 4, 4],
  },
  {
    iso: "VN",
    label: "Vietnam",
    dialCode: "+84",
    placeholder: "91 234 5678",
    maxDigits: 9,
    groups: [2, 3, 4],
  },
  {
    iso: "IN",
    label: "India",
    dialCode: "+91",
    placeholder: "98765 43210",
    maxDigits: 10,
    groups: [5, 5],
  },
  {
    iso: "AE",
    label: "United Arab Emirates",
    dialCode: "+971",
    placeholder: "50 123 4567",
    maxDigits: 9,
    groups: [2, 3, 4],
  },
  {
    iso: "DE",
    label: "Germany",
    dialCode: "+49",
    placeholder: "151 2345 6789",
    maxDigits: 11,
    groups: [3, 4, 4],
  },
  {
    iso: "FR",
    label: "France",
    dialCode: "+33",
    placeholder: "6 12 34 56 78",
    maxDigits: 9,
    groups: [1, 2, 2, 2, 2],
  },
  {
    iso: "ES",
    label: "Spain",
    dialCode: "+34",
    placeholder: "612 34 56 78",
    maxDigits: 9,
    groups: [3, 2, 2, 2],
  },
  {
    iso: "IT",
    label: "Italy",
    dialCode: "+39",
    placeholder: "312 345 6789",
    maxDigits: 10,
    groups: [3, 3, 4],
  },
  {
    iso: "NZ",
    label: "New Zealand",
    dialCode: "+64",
    placeholder: "21 123 4567",
    maxDigits: 9,
    groups: [2, 3, 4],
  },
];

function formatLocalDigits(
  input: string,
  maxDigits: number,
  groups: readonly number[],
): string {
  const digitsOnly = input.replace(/\D/g, "").slice(0, maxDigits);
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
  const [selectedDial, setSelectedDial] = useState(defaultDialCode);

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

  function handleCountryChange(nextDial: string) {
    setSelectedDial(nextDial);
    const nextOption =
      COUNTRY_DIAL_OPTIONS.find((option) => option.dialCode === nextDial) ??
      COUNTRY_DIAL_OPTIONS[0];
    const local = formatLocalDigits(
      parsed.local,
      nextOption.maxDigits,
      nextOption.groups,
    );
    onChange(local ? `${nextDial} ${local}` : "");
  }

  function handleLocalChange(nextRaw: string) {
    const formatted = formatLocalDigits(
      nextRaw,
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
      <div className="relative flex shrink-0 items-center border-r border-line bg-canvas/60">
        <select
          aria-label="Country calling code"
          value={activeDial}
          disabled={disabled}
          onChange={(event) => handleCountryChange(event.target.value)}
          className="h-full appearance-none bg-transparent py-0 pr-7 pl-2.5 text-xs font-medium text-ink focus:outline-none disabled:cursor-not-allowed"
        >
          {COUNTRY_DIAL_OPTIONS.map((option) => (
            <option key={option.iso} value={option.dialCode}>
              {option.iso} {option.dialCode}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-2 size-3 -translate-y-1/2 text-muted"
          aria-hidden
        />
      </div>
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
