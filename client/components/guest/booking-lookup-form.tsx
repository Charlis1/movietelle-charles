"use client";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { verifyGuestBooking } from "@/controllers/guest-controller";

const lookupSchema = z.object({
  reference: z
    .string()
    .trim()
    .min(4, "Enter the booking reference from your email."),
  email: z.string().trim().email("Enter the email used for this booking."),
});

type LookupValues = z.infer<typeof lookupSchema>;

export function BookingLookupForm({
  propertyId,
  redirectBase = "/check-in",
}: {
  propertyId?: string;
  redirectBase?: "/check-in" | "/check-out";
}) {
  const router = useRouter();
  const isCheckout = redirectBase === "/check-out";
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LookupValues>({
    resolver: zodResolver(lookupSchema),
    defaultValues: { reference: "", email: "" },
  });

  const lookup = useMutation({
    mutationFn: (values: LookupValues) =>
      verifyGuestBooking({ ...values, propertyId }),
    onSuccess: (reservation) => {
      router.push(`${redirectBase}/${reservation.token}`);
    },
  });

  return (
    <form
      onSubmit={handleSubmit((values) => lookup.mutate(values))}
      className="space-y-4"
      noValidate
    >
      <Field
        label="Booking reference"
        htmlFor="booking-reference"
        required
        error={errors.reference?.message}
      >
        <Input
          id="booking-reference"
          autoComplete="off"
          placeholder="Your booking reference"
          invalid={Boolean(errors.reference)}
          {...register("reference")}
        />
      </Field>
      <Field
        label="Email address"
        htmlFor="booking-email"
        required
        error={errors.email?.message}
        hint="We only use this to match your booking."
      >
        <Input
          id="booking-email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          invalid={Boolean(errors.email)}
          {...register("email")}
        />
      </Field>
      {lookup.isError ? (
        <div className="flex items-start gap-2 rounded-control border border-danger/20 bg-danger/8 p-3 text-xs leading-5 text-danger">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {lookup.error instanceof Error
            ? lookup.error.message
            : "We could not verify that booking."}
        </div>
      ) : null}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        loading={lookup.isPending}
      >
        {isCheckout ? "Continue to check-out" : "Continue to registration"}
        {!lookup.isPending ? (
          <ArrowRight className="size-4" aria-hidden />
        ) : null}
      </Button>
    </form>
  );
}
