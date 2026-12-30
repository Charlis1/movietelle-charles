import { formatCurrency } from "@/lib/format";
import type { StayPricing } from "@/controllers/stay-pricing";
import type { PricingSnapshot } from "@/controllers/domain-types";
import { snapshotStayUnits } from "@/controllers/stay-pricing";

export function PricingSummary({
  pricing,
  showPayment = true,
}: {
  pricing: StayPricing | PricingSnapshot;
  showPayment?: boolean;
}) {
  const { hours, hourlyRate } =
    "hours" in pricing
      ? { hours: pricing.hours, hourlyRate: pricing.hourlyRate }
      : snapshotStayUnits(pricing);
  return (
    <div className="space-y-2.5 text-sm">
      <div className="flex items-center justify-between gap-3 text-muted">
        <span>
          {formatCurrency(hourlyRate)} × {hours}{" "}
          {hours === 1 ? "hour" : "hours"}
        </span>
        <span className="text-ink">{formatCurrency(pricing.subtotal)}</span>
      </div>
      <div className="flex items-center justify-between gap-3 text-muted">
        <span>Taxes &amp; fees ({pricing.taxRatePercent}%)</span>
        <span className="text-ink">{formatCurrency(pricing.taxAmount)}</span>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5 font-semibold text-ink">
        <span>Total reservation</span>
        <span>{formatCurrency(pricing.total)}</span>
      </div>
      {showPayment ? (
        <div className="mt-3 space-y-2 rounded-control bg-canvas px-3 py-3">
          <div className="flex items-center justify-between gap-3 text-xs text-muted">
            <span>
              {pricing.paymentOption === "deposit" ? "Deposit" : "Full payment"}
            </span>
            <span className="font-semibold text-ink">
              {formatCurrency(pricing.dueNow)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 text-xs text-muted">
            <span>Remaining balance</span>
            <span className="text-ink">
              {formatCurrency(pricing.remainingBalance)}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
