"use client";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { useToday } from "@/hooks/use-today";
import { formatDateTime } from "@/lib/dates";
import { humanize } from "@/lib/format";
import { accessEligibility } from "@/controllers/app-data-queries";
import type {
  AppData,
  Property,
  Reservation,
} from "@/controllers/domain-types";
import { CircleAlert, Info, KeyRound, Lock, ShieldCheck } from "lucide-react";

export function AccessStatus({
  data,
  reservation,
  property: propertyProp,
}: {
  data: AppData;
  reservation: Reservation;
  /**
   * Token-scoped property from the check-in context. The public catalog
   * strips access instructions, so the catalog copy in `data` can never
   * show released instructions; the context copy includes them only after
   * staff release (enforced server-side).
   */
  property?: Property;
}) {
  const today = useToday();
  const revoked =
    reservation.bookingStatus === "cancelled" ||
    ["checked_out", "cancelled", "expired"].includes(
      reservation.operationalStatus,
    );
  const unlocked = !revoked && Boolean(reservation.accessReleasedAt);
  const property =
    propertyProp ??
    data.properties.find((item) => item.id === reservation.propertyId);
  const effectiveData = property
    ? {
        ...data,
        properties: [
          ...data.properties.filter((item) => item.id !== property.id),
          property,
        ],
      }
    : data;
  const eligibility = accessEligibility(
    effectiveData,
    reservation,
    today || reservation.checkIn,
  );

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line bg-canvas/50 px-5 py-4">
        <div className="flex items-center gap-2">
          {unlocked ? (
            <KeyRound className="size-4 text-success" aria-hidden />
          ) : (
            <Lock className="size-4 text-muted" aria-hidden />
          )}
          <h3 className="text-sm font-semibold text-ink">Manual room access</h3>
        </div>
        <Badge tone={unlocked ? "success" : "neutral"}>
          {revoked ? "Revoked" : unlocked ? "Unlocked" : "Locked"}
        </Badge>
      </div>

      {revoked ? (
        <div className="px-5 py-5">
          <div className="flex items-start gap-2.5 rounded-control border border-line bg-canvas/50 p-3.5">
            <Lock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
            <div>
              <p className="text-[13px] font-medium text-ink">
                Access has been revoked
              </p>
              <p className="mt-1 text-xs leading-5 text-muted">
                Manual access details are no longer shown once a stay is checked
                out, cancelled, or expired.
              </p>
            </div>
          </div>
        </div>
      ) : unlocked && property ? (
        <div className="divide-y divide-line">
          {reservation.accessPasscode ? (
            <div className="bg-success/5 px-5 py-4">
              <p className="text-[11px] font-semibold tracking-[0.1em] text-success uppercase">
                Door lock passcode
              </p>
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-[0.22em] text-ink">
                {reservation.accessPasscode}
              </p>
              <p className="mt-1 text-xs text-muted">
                Valid{" "}
                <span className="font-medium text-ink">
                  {formatDateTime(
                    reservation.accessPasscodeValidFrom ?? reservation.checkIn,
                  )}
                </span>{" "}
                –{" "}
                <span className="font-medium text-ink">
                  {formatDateTime(
                    reservation.accessPasscodeValidUntil ??
                      reservation.checkOut,
                  )}
                </span>
              </p>
            </div>
          ) : null}
          {property.accessInstructions.length > 0 ? (
            property.accessInstructions.map((instruction) => (
              <div key={instruction.id} className="px-5 py-4">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-primary/8 px-2 py-0.5 text-[10px] font-medium text-primary">
                    {humanize(instruction.type)}
                  </span>
                  <p className="text-[13px] font-medium text-ink">
                    {instruction.label}
                  </p>
                </div>
                <p className="mt-2 text-xs leading-6 text-muted">
                  {instruction.details}
                </p>
              </div>
            ))
          ) : !reservation.accessPasscode ? (
            <div className="px-5 py-5 text-xs leading-5 text-muted">
              Access has been released, but no manual access instructions are
              listed yet. Contact {property.managerName} at{" "}
              <span className="font-medium text-ink">
                {property.managerPhone}
              </span>{" "}
              for arrival details.
            </div>
          ) : null}
        </div>
      ) : (
        <div className="px-5 py-5">
          <div className="flex items-start gap-2.5 rounded-control border border-warning/25 bg-warning/8 p-3.5">
            <CircleAlert
              className="mt-0.5 size-4 shrink-0 text-warning"
              aria-hidden
            />
            <div>
              <p className="text-[13px] font-medium text-ink">
                Access is still locked
              </p>
              <p className="mt-1 text-xs leading-5 text-muted">
                Room access is released only after staff review your ID and all
                booking conditions are satisfied.
              </p>
            </div>
          </div>
          <ul className="mt-4 space-y-2 text-xs leading-5 text-muted">
            {eligibility.reasons.map((reason) => (
              <li key={reason} className="flex items-start gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-line" />
                {reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!revoked && reservation.operationalStatus !== "checked_in" ? (
        <div className="flex items-start gap-2 border-t border-line bg-canvas/40 px-5 py-3.5 text-[11px] leading-5 text-muted">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <p>
            Submitting this form is{" "}
            <strong className="font-semibold text-ink">not</strong> the same as
            checking in. A staff member must confirm your arrival before you
            enter the unit. Check-in links never grant access on their own.
          </p>
        </div>
      ) : null}
      <div className="flex items-center gap-1.5 border-t border-line px-5 py-3 text-[11px] text-muted">
        <ShieldCheck className="size-3.5 text-success" aria-hidden />
        Access is released by staff after registration and identity review
      </div>
    </Card>
  );
}
