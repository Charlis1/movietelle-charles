"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { PaymentMethod } from "@/controllers/domain-types";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import { formatCurrency } from "@/lib/format";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

const METHODS: PaymentMethod[] = [
  "Cash",
  "GCash",
  "Maya",
  "Bank transfer",
  "Card",
];

const recordPaymentSchema = z.object({
  reservationId: z.string().min(1, "Select a reservation."),
  amount: z
    .number({ error: "Enter a payment amount." })
    .min(1, "Amount must be at least ₱1.")
    .max(100_000_000, "Amount is too large."),
  method: z.enum(["Cash", "GCash", "Maya", "Bank transfer", "Card"]),
  status: z.enum(["paid", "partial", "pending", "overdue"]),
  reference: z
    .string()
    .trim()
    .max(160, "Keep reference under 160 characters.")
    .optional()
    .default(""),
  paidDate: z.string().min(10, "Choose a payment date."),
});

type FormInput = z.input<typeof recordPaymentSchema>;
type FormValues = z.output<typeof recordPaymentSchema>;

export function PaymentCreateDialog({
  open,
  defaultReservationId,
  onClose,
}: {
  open: boolean;
  defaultReservationId?: string;
  onClose: () => void;
}) {
  const { data, recordPayment } = useAppData();
  const today = useToday();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const eligibleReservations = useMemo(
    () =>
      data.reservations
        .filter(
          (item) =>
            item.bookingStatus !== "cancelled" &&
            !["cancelled", "expired"].includes(item.operationalStatus),
        )
        .toSorted((a, b) => {
          if (a.balance > 0 && b.balance <= 0) return -1;
          if (b.balance > 0 && a.balance <= 0) return 1;
          return b.createdAt.localeCompare(a.createdAt);
        }),
    [data.reservations],
  );

  const initialReservation =
    eligibleReservations.find((item) => item.id === defaultReservationId) ??
    eligibleReservations[0];

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(recordPaymentSchema),
    mode: "onBlur",
    defaultValues: {
      reservationId: initialReservation?.id ?? "",
      amount:
        initialReservation && initialReservation.balance > 0
          ? initialReservation.balance
          : (initialReservation?.totalAmount ?? 0),
      method: "Cash",
      status: "paid",
      reference: "",
      paidDate: today || "",
    },
  });

  const selectedReservationId = useWatch({ control, name: "reservationId" });
  const selectedReservation = eligibleReservations.find(
    (item) => item.id === selectedReservationId,
  );

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const saved = await recordPayment({
        reservationId: values.reservationId,
        amount: values.amount,
        method: values.method,
        status: values.status,
        reference: values.reference || undefined,
        paidAt: values.paidDate
          ? `${values.paidDate}T11:00:00.000Z`
          : undefined,
      });
      await queryClient.invalidateQueries({
        queryKey: ["admin-list", "payments"],
      });
      toast.success("Payment recorded", {
        description: `${saved.reference} (${formatCurrency(saved.amount)}) added to the ledger.`,
      });
      onClose();
    } catch (error) {
      setSubmitError(userFacingError(error, "Unable to record payment."));
    }
  });

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!isSubmitting) {
          onClose();
        }
      }}
      title="Record payment"
      titleClassName="font-heading text-xl font-normal"
      description="Add an arrival balance, walk-in collection, or supplemental payment to a reservation."
      size="lg"
      bodyClassName="overflow-y-auto p-5 sm:p-6"
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="record-payment-form"
            variant="primary"
            size="sm"
            loading={isSubmitting}
            disabled={!eligibleReservations.length}
          >
            {isSubmitting ? "Recording…" : "Record payment"}
          </Button>
        </>
      }
    >
      <form
        id="record-payment-form"
        onSubmit={onSubmit}
        noValidate
        className="space-y-4"
      >
        <Field
          label="Reservation"
          htmlFor="rp-reservation"
          required
          error={errors.reservationId?.message}
        >
          <Select
            id="rp-reservation"
            invalid={Boolean(errors.reservationId)}
            {...register("reservationId", {
              onChange: (event) => {
                const nextId = String(event.target.value);
                const next = eligibleReservations.find(
                  (item) => item.id === nextId,
                );
                if (next) {
                  setValue(
                    "amount",
                    next.balance > 0 ? next.balance : next.totalAmount,
                    { shouldValidate: true },
                  );
                }
              },
            })}
          >
            {eligibleReservations.length === 0 ? (
              <option value="">No active reservations</option>
            ) : (
              eligibleReservations.map((reservation) => {
                const guest = data.guests.find(
                  (item) => item.id === reservation.guestId,
                );
                return (
                  <option key={reservation.id} value={reservation.id}>
                    {reservation.code} · {guest?.fullName ?? "Guest"} · Balance{" "}
                    {formatCurrency(reservation.balance)}
                  </option>
                );
              })
            )}
          </Select>
        </Field>

        {selectedReservation ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-canvas/50 px-3.5 py-2.5 text-xs">
            <span className="text-muted">
              Stay total: {formatCurrency(selectedReservation.totalAmount)}
            </span>
            <span className="font-semibold text-ink tabular-nums">
              Remaining balance: {formatCurrency(selectedReservation.balance)}
            </span>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Amount"
            htmlFor="rp-amount"
            required
            error={errors.amount?.message}
          >
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted">
                ₱
              </span>
              <Input
                id="rp-amount"
                type="number"
                min={1}
                className="pl-7 tabular-nums"
                invalid={Boolean(errors.amount)}
                {...register("amount", { valueAsNumber: true })}
              />
            </div>
          </Field>
          <Field label="Payment method" htmlFor="rp-method" required>
            <Select id="rp-method" {...register("method")}>
              {METHODS.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status" htmlFor="rp-status" required>
            <Select id="rp-status" {...register("status")}>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="pending">Pending</option>
              <option value="overdue">Overdue</option>
            </Select>
          </Field>
          <Field
            label="Payment date"
            htmlFor="rp-date"
            required
            error={errors.paidDate?.message}
          >
            <Input
              id="rp-date"
              type="date"
              invalid={Boolean(errors.paidDate)}
              {...register("paidDate")}
            />
          </Field>
          <Field
            label="Reference"
            htmlFor="rp-reference"
            hint="Optional · auto-generated if left blank"
            error={errors.reference?.message}
            className="sm:col-span-2"
          >
            <Input
              id="rp-reference"
              placeholder="GCASH-992104 or OR-2026-014"
              invalid={Boolean(errors.reference)}
              {...register("reference")}
            />
          </Field>
        </div>

        {submitError ? (
          <p role="alert" className="text-xs leading-5 text-danger">
            {submitError}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
