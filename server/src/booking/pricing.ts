import { nightsBetween } from "../lib/dates.js";
import type { PaymentOption } from "./types.js";

export interface AppSettingsForPricing {
  taxRatePercent: number;
  depositPolicy: "percentage" | "fixed";
  depositValue: number;
}

export interface StayPricing {
  nights: number;
  nightlyRate: number;
  subtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  total: number;
  paymentOption: PaymentOption;
  depositPolicy: AppSettingsForPricing["depositPolicy"];
  depositValue: number;
  depositAmount: number;
  dueNow: number;
  remainingBalance: number;
}

function configuredDepositAmount(
  total: number,
  settings: AppSettingsForPricing,
): number {
  const raw =
    settings.depositPolicy === "fixed"
      ? settings.depositValue
      : total * (settings.depositValue / 100);
  return Math.min(total, Math.max(0, Math.round(raw)));
}

export function depositIsAvailable(
  total: number,
  settings: AppSettingsForPricing,
): boolean {
  const deposit = configuredDepositAmount(total, settings);
  return deposit > 0 && deposit < total;
}

export function calculateStayPricing({
  nightlyRate,
  checkIn,
  checkOut,
  settings,
  paymentOption,
}: {
  nightlyRate: number;
  checkIn: string;
  checkOut: string;
  settings: AppSettingsForPricing;
  paymentOption: PaymentOption;
}): StayPricing {
  const nights = nightsBetween(checkIn, checkOut);
  const subtotal = nightlyRate * nights;
  const taxAmount = Math.round(subtotal * (settings.taxRatePercent / 100));
  const total = subtotal + taxAmount;
  const depositAmount = configuredDepositAmount(total, settings);
  const dueNow = paymentOption === "deposit" ? depositAmount : total;
  return {
    nights,
    nightlyRate,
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

export function toPricingSnapshot(pricing: StayPricing, capturedAt: string) {
  return {
    nightlyRate: pricing.nightlyRate,
    nights: pricing.nights,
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
