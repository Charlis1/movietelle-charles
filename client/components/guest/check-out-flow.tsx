"use client";

import { StaySummary } from "@/components/guest/stay-summary";
import { useAppData } from "@/components/providers/app-data-provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Checkbox } from "@/components/ui/form-controls";
import { Select, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/dates";
import { userFacingError } from "@/lib/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchCheckInContext } from "@/controllers/guest-controller";
import {
  CircleAlert,
  CircleCheck,
  Clock3,
  KeyRound,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const checkoutSchema = z.object({
  belongings: z.boolean().refine((value) => value === true, {
    message: "Confirm you have taken all personal belongings.",
  }),
  inventory: z.boolean().refine((value) => value === true, {
    message: "Confirm the unit is left in reasonable condition.",
  }),
  notes: z.string().max(500, "Keep notes under 500 characters."),
});

type CheckoutValues = z.infer<typeof checkoutSchema>;

export function CheckOutFlow({ token }: { token: string }) {
  const { submitGuestCheckout } = useAppData();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const normalizedToken = token.trim().toLowerCase();
  const contextQuery = useQuery({
    queryKey: ["check-in-context", normalizedToken],
    queryFn: () => fetchCheckInContext(normalizedToken),
    enabled: Boolean(normalizedToken),
    retry: false,
  });

  const reservation = contextQuery.data?.reservation;
  const guest = contextQuery.data?.guest;
  const property = contextQuery.data?.property;
  const room = contextQuery.data?.room;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    mode: "onBlur",
    defaultValues: { belongings: false, inventory: false, notes: "" },
  });
  const [done, setDone] = useState(false);
  const [recordedCheckedOutAt, setRecordedCheckedOutAt] = useState<
    string | null
  >(null);
  const [hostRating, setHostRating] = useState(0);
  const [hostReviewComment, setHostReviewComment] = useState("");

  const onSubmit = handleSubmit(async (values) => {
    if (!reservation) {
      return;
    }
    try {
      await submitGuestCheckout({
        token: normalizedToken,
        notes: values.notes,
        inventoryConfirmed: values.inventory,
        hostReview:
          hostRating >= 1
            ? {
                rating: hostRating,
                comment: hostReviewComment.slice(0, 500),
              }
            : undefined,
      });
      setRecordedCheckedOutAt(new Date().toISOString());
      await queryClient.invalidateQueries({
        queryKey: ["check-in-context", normalizedToken],
      });
      toast.success("Check-out confirmed", {
        description:
          "Your departure has been recorded. Staff will verify the unit.",
      });
      setDone(true);
    } catch (error) {
      toast.error("Could not confirm check-out", {
        description: userFacingError(error, "Try again shortly."),
      });
    }
  });

  const resetLink = useCallback(() => {
    try {
      window.localStorage.removeItem(
        `movietelle:registration-draft:${normalizedToken}`,
      );
    } catch {}
  }, [normalizedToken]);

  useEffect(() => {
    if (done) {
      resetLink();
    }
  }, [done, resetLink]);

  // Token-scoped context only: don't gate on the public catalog fetch.
  if (contextQuery.isPending) {
    return (
      <div
        className="mx-auto max-w-5xl px-5 py-12 sm:px-8"
        aria-busy="true"
        aria-label="Loading express check-out"
      >
        <div className="grid gap-8 lg:grid-cols-[1.25fr_0.75fr]">
          <Card className="p-6 sm:p-8 space-y-6">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
                Express check-out
              </p>
              <h1 className="mt-2 font-heading text-2xl font-normal text-ink">
                <Skeleton>Confirm your departure</Skeleton>
              </h1>
              <p className="mt-1.5 text-sm text-muted">
                <Skeleton className="block">
                  Complete the quick departure checklist so our team can verify
                  your unit and close out your stay.
                </Skeleton>
              </p>
            </div>
            <div className="space-y-4 border-t border-line pt-5">
              <div className="text-sm">
                <Skeleton className="block">
                  I have taken all personal belongings from the unit
                </Skeleton>
              </div>
              <div className="text-sm">
                <Skeleton className="block">
                  The unit is left in reasonable condition and doors are locked
                </Skeleton>
              </div>
            </div>
            <div className="flex justify-end border-t border-line pt-5">
              <Skeleton className="rounded-control px-4 py-2 text-sm font-medium">
                Confirm check-out
              </Skeleton>
            </div>
          </Card>

          <Card className="p-6 space-y-4 h-fit">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
              Stay summary
            </p>
            <h2 className="font-heading text-lg font-normal text-ink">
              <Skeleton>The Heritage Suites Makati</Skeleton>
            </h2>
            <dl className="space-y-2.5 border-t border-line pt-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Guest</dt>
                <dd>
                  <Skeleton>Alex Rivera</Skeleton>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Room</dt>
                <dd>
                  <Skeleton>Deluxe Suite 204</Skeleton>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Check-out</dt>
                <dd>
                  <Skeleton>Dec 30, 2026 · 12:00 PM</Skeleton>
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    );
  }

  if (contextQuery.isError || !reservation || !guest || !property || !room) {
    const errorCode =
      contextQuery.error &&
      typeof contextQuery.error === "object" &&
      "code" in contextQuery.error
        ? (contextQuery.error as { code?: string }).code
        : undefined;
    const isExpired = errorCode === "expired";
    const isTransient =
      contextQuery.isError &&
      errorCode !== "not_found" &&
      errorCode !== "expired" &&
      errorCode !== "invalid";

    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-lg flex-col items-center justify-center px-5 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-danger/10 text-danger">
          <CircleAlert className="size-6" aria-hidden />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-[-0.03em] text-ink">
          {isTransient
            ? "Could not load your check-out details"
            : isExpired
              ? "This check-out link has expired"
              : "We couldn't find that check-out link"}
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          {isTransient
            ? userFacingError(
                contextQuery.error,
                "Please check your connection and try again.",
              )
            : isExpired
              ? "This booking link is no longer active. Contact the property if you need assistance."
              : "Use the link in your booking confirmation or look up your reservation with your reference and email."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {isTransient ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => void contextQuery.refetch()}
            >
              Try again
            </Button>
          ) : null}
          <Link
            href="/check-out"
            className={buttonStyles({
              variant: isTransient ? "secondary" : "primary",
              size: "sm",
              className: "text-xs",
            })}
          >
            Look up my booking
          </Link>
        </div>
      </div>
    );
  }

  const checkedOut = done || reservation.operationalStatus === "checked_out";
  const canCheckOut = reservation.operationalStatus === "checked_in";
  const displayedCheckedOutAt =
    reservation.checkedOutAt ?? recordedCheckedOutAt;

  if (checkedOut) {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        <Card className="overflow-hidden">
          <div className="flex flex-col items-center px-5 py-10 text-center sm:px-10">
            <span className="flex size-14 items-center justify-center rounded-full bg-success/12 text-success">
              <CircleCheck className="size-7" aria-hidden />
            </span>
            <Badge tone="success" className="mt-5">
              Checked out
            </Badge>
            <h1 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
              Thank you for staying with us.
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-6 text-muted">
              Your departure for {property.name} has been recorded. Housekeeping
              will verify the unit and a staff member will confirm final
              inventory.
            </p>
            {displayedCheckedOutAt ? (
              <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
                <Clock3 className="size-3.5" aria-hidden />
                Recorded {formatDateTime(displayedCheckedOutAt)}
              </p>
            ) : null}
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Link
                href="/check-in"
                className={buttonStyles({ size: "sm", className: "text-xs" })}
              >
                Back to guest portal
              </Link>
              <Link
                href="/search"
                className={buttonStyles({
                  variant: "secondary",
                  size: "sm",
                  className: "text-xs",
                })}
              >
                Explore stays
              </Link>
            </div>
          </div>
          <div className="flex items-start gap-2.5 border-t border-line bg-canvas/40 px-5 py-4 text-xs leading-6 text-muted sm:px-10">
            <KeyRound
              className="mt-1 size-4 shrink-0 text-primary"
              aria-hidden
            />
            <p>
              Room access instructions have been revoked for this completed
              stay. Contact the property if you left anything behind.
            </p>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
      <div className="mb-7 text-center">
        <p className="mb-2 text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
          Self check-out
        </p>
        <h1 className="text-balance text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
          Ready to check out, {guest.fullName.split(" ")[0]}?
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted">
          Confirm a few details and your departure will be recorded. Check-out
          is a separate event from your earlier registration and check-in.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-hidden">
          <div className="border-b border-line px-5 py-5 sm:px-7">
            <div className="flex items-center gap-2 text-primary">
              <LogOut className="size-4" aria-hidden />
              <h2 className="text-sm font-semibold text-ink">
                Departure checklist
              </h2>
            </div>
            <p className="mt-2 text-xs leading-5 text-muted">
              {property.name} · {room.name} · {reservation.code}
            </p>
          </div>
          {canCheckOut ? (
            <form
              onSubmit={onSubmit}
              noValidate
              className="space-y-5 px-5 py-6 sm:px-7"
            >
              <div className="space-y-3">
                <div>
                  <Checkbox
                    id="checkout-belongings"
                    label="I have taken all personal belongings."
                    description="Lost items found after check-out are handled by the property."
                    {...register("belongings")}
                  />
                  {errors.belongings?.message ? (
                    <p role="alert" className="mt-1 pl-6 text-xs text-danger">
                      {errors.belongings.message}
                    </p>
                  ) : null}
                </div>
                <div>
                  <Checkbox
                    id="checkout-inventory"
                    label="The unit is left in reasonable condition."
                    description="Normal use is expected; report damage in the notes below."
                    {...register("inventory")}
                  />
                  {errors.inventory?.message ? (
                    <p role="alert" className="mt-1 pl-6 text-xs text-danger">
                      {errors.inventory.message}
                    </p>
                  ) : null}
                </div>
              </div>
              <Field
                label="Notes for staff (optional)"
                htmlFor="checkout-notes"
                error={errors.notes?.message}
                hint="Mention damaged items, lost keys, or anything we should know."
              >
                <Textarea
                  id="checkout-notes"
                  placeholder="Everything is in order."
                  {...register("notes")}
                />
              </Field>
              <Field
                label="Rate your stay (optional)"
                htmlFor="checkout-host-rating"
                hint="Helps other guests choose property managers on the marketplace."
              >
                <Select
                  id="checkout-host-rating"
                  value={String(hostRating)}
                  onChange={(event) =>
                    setHostRating(Number(event.target.value))
                  }
                >
                  <option value={0}>Skip</option>
                  <option value={5}>5 — Excellent</option>
                  <option value={4}>4 — Good</option>
                  <option value={3}>3 — Okay</option>
                  <option value={2}>2 — Fair</option>
                  <option value={1}>1 — Poor</option>
                </Select>
              </Field>
              <Field
                label="Public review (optional)"
                htmlFor="checkout-host-review"
                hint={
                  hostRating >= 1
                    ? `Shown publicly on the host's storefront (${hostReviewComment.length}/500).`
                    : "Select a rating above to leave a public review."
                }
              >
                <Textarea
                  id="checkout-host-review"
                  placeholder="Share a short note about your host."
                  maxLength={500}
                  disabled={hostRating < 1}
                  value={hostReviewComment}
                  onChange={(event) =>
                    setHostReviewComment(event.target.value.slice(0, 500))
                  }
                />
              </Field>
              <div className="flex items-start gap-2.5 rounded-control border border-primary/15 bg-primary/5 p-4">
                <ShieldCheck
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden
                />
                <p className="text-xs leading-5 text-muted">
                  Your departure is saved to the workspace. Staff can follow up
                  on housekeeping from the admin desk.
                </p>
              </div>
              <div className="flex items-center justify-end gap-3 border-t border-line pt-5">
                <Link
                  href="/check-in"
                  className={buttonStyles({ size: "sm", className: "text-xs" })}
                >
                  Cancel
                </Link>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={isSubmitting}
                >
                  {isSubmitting ? "Confirming…" : "Confirm check-out"}
                  {!isSubmitting ? (
                    <LogOut className="size-3.5" aria-hidden />
                  ) : null}
                </Button>
              </div>
            </form>
          ) : (
            <div className="px-5 py-6 sm:px-7">
              <div className="flex items-start gap-2.5 rounded-control border border-warning/25 bg-warning/8 p-4">
                <CircleAlert
                  className="mt-0.5 size-4 shrink-0 text-warning"
                  aria-hidden
                />
                <div>
                  <p className="text-[13px] font-medium text-ink">
                    You are not checked in yet
                  </p>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    Check-out becomes available after staff confirm your
                    arrival. Your current status is{" "}
                    <strong className="font-semibold text-ink">
                      {reservation.operationalStatus.replaceAll("_", " ")}
                    </strong>
                    .
                  </p>
                </div>
              </div>
              <Link
                href={`/check-in/${reservation.token}`}
                className={buttonStyles({
                  variant: "primary",
                  size: "sm",
                  className: "mt-5 text-xs",
                })}
              >
                Go to my registration
              </Link>
            </div>
          )}
        </Card>

        <StaySummary
          reservation={reservation}
          property={property}
          room={room}
          guestName={guest.fullName}
          compact
        />
      </div>
    </div>
  );
}
