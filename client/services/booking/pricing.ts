import { hoursBetween } from "@/lib/dates";
import type {
  AppSettings,
  PaymentOption,
  PricingSnapshot,
} from "@/types/domain";

export interface StayPricing {
  hours: number;
  hourlyRate: number;
  subtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  total: number;
  paymentOption: PaymentOption;
  depositPolicy: AppSettings["depositPolicy"];
  depositValue: number;
  depositAmount: number;
  dueNow: number;
  remainingBalance: number;
}

export function configuredDepositAmount(
  total: number,
  settings: AppSettings,
): number {
  const raw =
    settings.depositPolicy === "fixed"
      ? settings.depositValue
      : total * (settings.depositValue / 100);
  return Math.min(total, Math.max(0, Math.round(raw)));
}

export function calculateStayPricing({
  hourlyRate,
  checkIn,
  checkOut,
  settings,
  paymentOption,
}: {
  hourlyRate: number;
  checkIn: string;
  checkOut: string;
  settings: AppSettings;
  paymentOption: PaymentOption;
}): StayPricing {
  const hours = hoursBetween(checkIn, checkOut);
  const subtotal = hourlyRate * hours;
  const taxAmount = Math.round(subtotal * (settings.taxRatePercent / 100));
  const total = subtotal + taxAmount;
  const depositAmount = configuredDepositAmount(total, settings);
  const dueNow = paymentOption === "deposit" ? depositAmount : total;
  return {
    hours,
    hourlyRate,
    subtotal,
    taxRatePercent: settings.taxRatePercent,
    taxAmount,
    total,
    paymentOption,
    depositPolicy: settings.depositPolicy,
    depositValue: settings.depositValue,
    depositAmount,
    dueNow,
    remainingBalance: Math.max(0, total - dueNow),
  };
}

export function depositIsAvailable(
  total: number,
  settings: AppSettings,
): boolean {
  const amount = configuredDepositAmount(total, settings);
  return amount > 0 && amount < total;
}

export function toPricingSnapshot(
  pricing: StayPricing,
  capturedAt: string,
): PricingSnapshot {
  return {
    hourlyRate: pricing.hourlyRate,
    hours: pricing.hours,
    subtotal: pricing.subtotal,
    taxRatePercent: pricing.taxRatePercent,
    taxAmount: pricing.taxAmount,
    total: pricing.total,
    paymentOption: pricing.paymentOption,
    depositPolicy: pricing.depositPolicy,
    depositValue: pricing.depositValue,
    dueNow: pricing.dueNow,
    remainingBalance: pricing.remainingBalance,
    capturedAt,
  };
}

/** Reads hours/rate from hourly or legacy nightly pricing snapshots. */
export function snapshotStayUnits(pricing: PricingSnapshot): {
  hours: number;
  hourlyRate: number;
} {
  return {
    hours: pricing.hours ?? (pricing.nights ?? 0) * 24,
    hourlyRate:
      pricing.hourlyRate ?? (pricing.nightlyRate ?? 0) / 24,
  };
}
