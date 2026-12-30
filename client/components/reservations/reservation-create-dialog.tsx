"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/number-stepper";
import { PhoneInput } from "@/components/ui/phone-input";
import { useToast } from "@/components/ui/toast";
import type { PaymentMethod } from "@/controllers/domain-types";
import { calculateStayPricing } from "@/controllers/stay-pricing";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import { addDays } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import {
  isStrictEmail,
  isStrictInternationalPhone,
  isStrictPersonName,
} from "@/lib/phone";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

const PAYMENT_METHODS: PaymentMethod[] = [
  "Cash",
  "GCash",
  "Maya",
  "Bank transfer",
  "Card",
];

const manualBookingSchema = z
  .object({
    propertyId: z.string().min(1, "Select a property."),
    roomId: z.string().min(1, "Select a room."),
    checkIn: z.string().min(1, "Choose a check-in date."),
    checkOut: z.string().min(1, "Choose a check-out date."),
    adults: z
      .number({ error: "Enter number of adults." })
      .int("Use a whole number.")
      .min(1, "At least 1 adult is required.")
      .max(20, "Up to 20 adults."),
    children: z
      .number({ error: "Enter number of children." })
      .int("Use a whole number.")
      .min(0, "Cannot be negative.")
      .max(20, "Up to 20 children."),
    fullName: z
      .string()
      .trim()
      .min(2, "Enter the guest's full name.")
      .max(120, "Keep the name under 120 characters.")
      .refine(isStrictPersonName, "Enter a valid name using letters only."),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(160, "Keep the email under 160 characters.")
      .refine(
        isStrictEmail,
        "Enter a valid email address (e.g. name@domain.com).",
      ),
    phone: z
      .string()
      .trim()
      .max(40, "Keep the phone number under 40 characters.")
      .refine(
        isStrictInternationalPhone,
        "Use country code + digits (e.g. +63 917 555 0101 or +1 415 555 0199).",
      ),
    address: z.string().trim().max(300).optional().default(""),
    city: z.string().trim().max(100).optional().default(""),
    country: z.string().trim().max(100).optional().default("Philippines"),
    paymentStatus: z.enum(["pending", "partial", "paid"]),
    paymentMethod: z.enum(["Cash", "GCash", "Maya", "Bank transfer", "Card"]),
    amountPaid: z
      .number({ error: "Enter a valid amount." })
      .min(0, "Cannot be negative.")
      .optional(),
    specialRequests: z.string().trim().max(600).optional().default(""),
    notes: z.string().trim().max(600).optional().default(""),
  })
  .refine((data) => data.checkOut > data.checkIn, {
    message: "Check-out must be after check-in.",
    path: ["checkOut"],
  });

type FormInput = z.input<typeof manualBookingSchema>;
type FormValues = z.output<typeof manualBookingSchema>;

export function ReservationCreateDialog({
  open,
  defaultPropertyId,
  onClose,
  onCreated,
}: {
  open: boolean;
  defaultPropertyId?: string;
  onClose: () => void;
  onCreated?: (reservationId: string) => void;
}) {
  const { data, createManualReservation } = useAppData();
  const today = useToday();
  const { toast } = useToast();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const initialPropertyId =
    defaultPropertyId &&
    defaultPropertyId !== "all" &&
    data.properties.some((item) => item.id === defaultPropertyId)
      ? defaultPropertyId
      : (data.properties[0]?.id ?? "");

  const initialRoomId =
    data.rooms.find(
      (room) =>
        room.propertyId === initialPropertyId &&
        room.status !== "blocked" &&
        room.status !== "maintenance",
    )?.id ??
    data.rooms.find((room) => room.propertyId === initialPropertyId)?.id ??
    "";

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(manualBookingSchema),
    mode: "onBlur",
    defaultValues: {
      propertyId: initialPropertyId,
      roomId: initialRoomId,
      checkIn: today || "",
      checkOut: today ? addDays(today, 2) : "",
      adults: 2,
      children: 0,
      fullName: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      country: "Philippines",
      paymentStatus: "pending",
      paymentMethod: "Cash",
      amountPaid: undefined,
      specialRequests: "",
      notes: "",
    },
  });

  const selectedPropertyId = useWatch({ control, name: "propertyId" });
  const selectedRoomId = useWatch({ control, name: "roomId" });
  const checkIn = useWatch({ control, name: "checkIn" });
  const checkOut = useWatch({ control, name: "checkOut" });
  const paymentStatus = useWatch({ control, name: "paymentStatus" });

  const propertyRooms = useMemo(
    () => data.rooms.filter((room) => room.propertyId === selectedPropertyId),
    [data.rooms, selectedPropertyId],
  );

  const selectedRoom = propertyRooms.find((room) => room.id === selectedRoomId);
  const selectedRoomType = selectedRoom
    ? data.roomTypes.find((rt) => rt.id === selectedRoom.roomTypeId)
    : undefined;
  const nightlyRate =
    selectedRoomType?.baseRate ?? selectedRoom?.ratePerNight ?? 0;

  const estimatedPricing = useMemo(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn || nightlyRate <= 0) {
      return null;
    }
    return calculateStayPricing({
      hourlyRate: nightlyRate,
      checkIn,
      checkOut,
      settings: data.settings,
      paymentOption: paymentStatus === "partial" ? "deposit" : "full",
    });
  }, [checkIn, checkOut, nightlyRate, data.settings, paymentStatus]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const created = await createManualReservation({
        roomId: values.roomId,
        checkIn: values.checkIn,
        checkOut: values.checkOut,
        adults: values.adults,
        children: values.children,
        guest: {
          fullName: values.fullName,
          email: values.email,
          phone: values.phone,
          address: values.address,
          city: values.city,
          country: values.country,
        },
        paymentStatus: values.paymentStatus,
        paymentMethod: values.paymentMethod,
        amountPaid:
          values.paymentStatus === "partial" ? values.amountPaid : undefined,
        specialRequests: values.specialRequests,
        notes: values.notes,
      });
      toast.success("Booking created", {
        description: `${created.reservation.code} is confirmed and ready for guest check-in.`,
      });
      onCreated?.(created.reservation.id);
      onClose();
    } catch (error) {
      setSubmitError(
        userFacingError(error, "Unable to create this manual booking."),
      );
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
      title="New manual booking"
      titleClassName="font-heading text-xl font-normal"
      description="Create a walk-in or direct desk reservation with live inventory lock enforcement."
      size="lg"
      bodyClassName="overflow-y-auto p-0"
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
            form="manual-booking-form"
            variant="primary"
            size="sm"
            loading={isSubmitting}
          >
            {isSubmitting ? "Creating…" : "Create booking"}
          </Button>
        </>
      }
    >
      <form
        id="manual-booking-form"
        onSubmit={onSubmit}
        noValidate
        className="divide-y divide-line"
      >
        <section className="space-y-4 px-5 py-5 sm:px-6">
          <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Stay &amp; unit
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Property"
              htmlFor="mb-property"
              required
              error={errors.propertyId?.message}
            >
              <Select
                id="mb-property"
                invalid={Boolean(errors.propertyId)}
                {...register("propertyId", {
                  onChange: (event) => {
                    const nextPropId = String(event.target.value);
                    const nextRoom =
                      data.rooms.find(
                        (room) =>
                          room.propertyId === nextPropId &&
                          room.status !== "blocked" &&
                          room.status !== "maintenance",
                      ) ??
                      data.rooms.find((room) => room.propertyId === nextPropId);
                    setValue("roomId", nextRoom?.id ?? "", {
                      shouldValidate: true,
                    });
                  },
                })}
              >
                {data.properties.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Room"
              htmlFor="mb-room"
              required
              error={errors.roomId?.message}
            >
              <Select
                id="mb-room"
                invalid={Boolean(errors.roomId)}
                {...register("roomId")}
              >
                {propertyRooms.length === 0 ? (
                  <option value="">No rooms in this property</option>
                ) : (
                  propertyRooms.map((room) => {
                    const rt = data.roomTypes.find(
                      (item) => item.id === room.roomTypeId,
                    );
                    const rate = rt?.baseRate ?? room.ratePerNight;
                    const cap = rt?.capacity ?? room.capacity;
                    const unavailable =
                      room.status === "blocked" ||
                      room.status === "maintenance";
                    return (
                      <option
                        key={room.id}
                        value={room.id}
                        disabled={unavailable}
                      >
                        {room.name} · {formatCurrency(rate)}/night · {cap}{" "}
                        guests
                        {unavailable ? ` (${room.status})` : ""}
                      </option>
                    );
                  })
                )}
              </Select>
            </Field>
            <Field
              label="Check-in"
              htmlFor="mb-checkin"
              required
              error={errors.checkIn?.message}
            >
              <Input
                id="mb-checkin"
                type="date"
                min={today || undefined}
                invalid={Boolean(errors.checkIn)}
                {...register("checkIn")}
              />
            </Field>
            <Field
              label="Check-out"
              htmlFor="mb-checkout"
              required
              error={errors.checkOut?.message}
            >
              <Input
                id="mb-checkout"
                type="date"
                min={checkIn || today || undefined}
                invalid={Boolean(errors.checkOut)}
                {...register("checkOut")}
              />
            </Field>
            <Field
              label="Adults"
              htmlFor="mb-adults"
              required
              error={errors.adults?.message}
            >
              <Controller
                control={control}
                name="adults"
                render={({ field }) => (
                  <NumberStepper
                    id="mb-adults"
                    label="adults"
                    value={field.value}
                    min={1}
                    max={20}
                    onChange={field.onChange}
                  />
                )}
              />
            </Field>
            <Field
              label="Children"
              htmlFor="mb-children"
              error={errors.children?.message}
            >
              <Controller
                control={control}
                name="children"
                render={({ field }) => (
                  <NumberStepper
                    id="mb-children"
                    label="children"
                    value={field.value}
                    min={0}
                    max={20}
                    onChange={field.onChange}
                  />
                )}
              />
            </Field>
          </div>
          {estimatedPricing ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-canvas/50 px-3.5 py-2.5 text-xs">
              <span className="text-muted">
                {estimatedPricing.hours}{" "}
                {estimatedPricing.hours === 1 ? "hour" : "hours"} ·{" "}
                {formatCurrency(estimatedPricing.hourlyRate)}/hour +{" "}
                {estimatedPricing.taxRatePercent}% tax
              </span>
              <span className="font-semibold text-ink tabular-nums">
                Estimated total: {formatCurrency(estimatedPricing.total)}
              </span>
            </div>
          ) : null}
        </section>

        <section className="space-y-4 px-5 py-5 sm:px-6">
          <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Lead guest
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Full name"
              htmlFor="mb-name"
              required
              error={errors.fullName?.message}
              className="sm:col-span-2"
            >
              <Input
                id="mb-name"
                placeholder="Juan Dela Cruz"
                invalid={Boolean(errors.fullName)}
                {...register("fullName")}
              />
            </Field>
            <Field
              label="Email"
              htmlFor="mb-email"
              required
              error={errors.email?.message}
            >
              <Input
                id="mb-email"
                type="email"
                placeholder="guest@example.com"
                invalid={Boolean(errors.email)}
                {...register("email")}
              />
            </Field>
            <Field
              label="Phone"
              htmlFor="mb-phone"
              required
              error={errors.phone?.message}
            >
              <Controller
                control={control}
                name="phone"
                render={({ field }) => (
                  <PhoneInput
                    id="mb-phone"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    invalid={Boolean(errors.phone)}
                  />
                )}
              />
            </Field>
            <Field
              label="City"
              htmlFor="mb-city"
              hint="Optional"
              error={errors.city?.message}
            >
              <Input
                id="mb-city"
                placeholder="Makati"
                invalid={Boolean(errors.city)}
                {...register("city")}
              />
            </Field>
            <Field
              label="Country"
              htmlFor="mb-country"
              hint="Optional"
              error={errors.country?.message}
            >
              <Input
                id="mb-country"
                placeholder="Philippines"
                invalid={Boolean(errors.country)}
                {...register("country")}
              />
            </Field>
          </div>
        </section>

        <section className="space-y-4 px-5 py-5 sm:px-6">
          <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Payment &amp; notes
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Payment status" htmlFor="mb-pay-status" required>
              <Select id="mb-pay-status" {...register("paymentStatus")}>
                <option value="pending">Unpaid (pay on arrival)</option>
                <option value="partial">Partial / deposit collected</option>
                <option value="paid">Paid in full</option>
              </Select>
            </Field>
            <Field label="Payment method" htmlFor="mb-pay-method" required>
              <Select id="mb-pay-method" {...register("paymentMethod")}>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </Select>
            </Field>
            {paymentStatus === "partial" ? (
              <Field
                label="Amount collected now"
                htmlFor="mb-amount-paid"
                hint={
                  estimatedPricing
                    ? `Defaults to ${formatCurrency(estimatedPricing.depositAmount)} if left blank`
                    : "Enter deposit amount collected"
                }
                error={errors.amountPaid?.message}
                className="sm:col-span-2"
              >
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted">
                    ₱
                  </span>
                  <Input
                    id="mb-amount-paid"
                    type="number"
                    min={1}
                    className="pl-7 tabular-nums"
                    invalid={Boolean(errors.amountPaid)}
                    {...register("amountPaid", {
                      setValueAs: (value: unknown) =>
                        value === "" || value === null || value === undefined
                          ? undefined
                          : Number(value),
                    })}
                  />
                </div>
              </Field>
            ) : null}
            <Field
              label="Special requests or desk notes"
              htmlFor="mb-notes"
              hint="Optional"
              error={errors.notes?.message}
              className="sm:col-span-2"
            >
              <Textarea
                id="mb-notes"
                rows={2}
                placeholder="Walk-in booking, early arrival, crib requested…"
                invalid={Boolean(errors.notes)}
                {...register("notes")}
              />
            </Field>
          </div>
          {submitError ? (
            <p role="alert" className="text-xs leading-5 text-danger">
              {submitError}
            </p>
          ) : null}
        </section>
      </form>
    </Dialog>
  );
}
