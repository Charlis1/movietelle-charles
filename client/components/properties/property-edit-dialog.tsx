"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/form-controls";
import { Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import type { Property } from "@/types/domain";
import { zodResolver } from "@hookform/resolvers/zod";
import { Save } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const propertySchema = z.object({
  managerName: z.string().trim().min(2, "Enter the manager's name."),
  managerPhone: z.string().trim().min(7, "Enter a reachable phone number."),
  checkInTime: z.string().regex(/^\d{2}:\d{2}$/, "Use 24-hour HH:MM format."),
  checkOutTime: z.string().regex(/^\d{2}:\d{2}$/, "Use 24-hour HH:MM format."),
  houseRules: z.string().trim().min(4, "Add at least one house rule."),
  requireRegistrationSubmitted: z.boolean(),
  requireIdentityReviewed: z.boolean(),
  requirePaymentCleared: z.boolean(),
  hoursBeforeArrival: z
    .number({ error: "Enter a number of hours." })
    .int("Use whole hours.")
    .min(0, "Use zero or more hours.")
    .max(168, "Use 168 hours or fewer."),
});

type PropertyFormValues = z.infer<typeof propertySchema>;

function valuesFromProperty(property: Property): PropertyFormValues {
  return {
    managerName: property.managerName,
    managerPhone: property.managerPhone,
    checkInTime: property.checkInTime,
    checkOutTime: property.checkOutTime,
    houseRules: property.houseRules.join("\n"),
    requireRegistrationSubmitted:
      property.releaseConditions.requireRegistrationSubmitted,
    requireIdentityReviewed: property.releaseConditions.requireIdentityReviewed,
    requirePaymentCleared: property.releaseConditions.requirePaymentCleared,
    hoursBeforeArrival: property.releaseConditions.hoursBeforeArrival,
  };
}

export function PropertyEditDialog({
  property,
  open,
  onClose,
}: {
  property: Property;
  open: boolean;
  onClose: () => void;
}) {
  const { upsertProperty } = useAppData();
  const { toast } = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<PropertyFormValues>({
    resolver: zodResolver(propertySchema),
    mode: "onBlur",
    defaultValues: valuesFromProperty(property),
  });

  useEffect(() => {
    if (open) {
      reset(valuesFromProperty(property));
    }
  }, [open, property, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await upsertProperty({
        ...property,
        managerName: values.managerName,
        managerPhone: values.managerPhone,
        checkInTime: values.checkInTime,
        checkOutTime: values.checkOutTime,
        houseRules: values.houseRules
          .split("\n")
          .map((rule) => rule.trim())
          .filter(Boolean),
        releaseConditions: {
          requireRegistrationSubmitted: values.requireRegistrationSubmitted,
          requireIdentityReviewed: values.requireIdentityReviewed,
          requirePaymentCleared: values.requirePaymentCleared,
          hoursBeforeArrival: values.hoursBeforeArrival,
        },
      });
      toast.success("Property settings saved", {
        description: `${property.name} now uses the updated release conditions.`,
      });
      onClose();
    } catch (error) {
      toast.error("Could not save property", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Edit ${property.name}`}
      description="Update contact details, house rules, and manual access release conditions."
      size="lg"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="property-edit-form"
            variant="primary"
            size="sm"
            loading={isSubmitting}
            disabled={!isDirty}
          >
            {isSubmitting ? "Saving…" : "Save changes"}
            {!isSubmitting ? <Save className="size-3.5" aria-hidden /> : null}
          </Button>
        </>
      }
    >
      <form
        id="property-edit-form"
        onSubmit={onSubmit}
        noValidate
        className="space-y-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Manager name"
            htmlFor="property-manager"
            required
            error={errors.managerName?.message}
          >
            <Input
              id="property-manager"
              invalid={Boolean(errors.managerName)}
              {...register("managerName")}
            />
          </Field>
          <Field
            label="Manager phone"
            htmlFor="property-phone"
            required
            error={errors.managerPhone?.message}
          >
            <Input
              id="property-phone"
              type="tel"
              invalid={Boolean(errors.managerPhone)}
              {...register("managerPhone")}
            />
          </Field>
          <Field
            label="Check-in time"
            htmlFor="property-checkin"
            required
            error={errors.checkInTime?.message}
            hint="24-hour format"
          >
            <Input
              id="property-checkin"
              type="time"
              invalid={Boolean(errors.checkInTime)}
              {...register("checkInTime")}
            />
          </Field>
          <Field
            label="Check-out time"
            htmlFor="property-checkout"
            required
            error={errors.checkOutTime?.message}
            hint="24-hour format"
          >
            <Input
              id="property-checkout"
              type="time"
              invalid={Boolean(errors.checkOutTime)}
              {...register("checkOutTime")}
            />
          </Field>
        </div>

        <Field
          label="House rules"
          htmlFor="property-rules"
          required
          error={errors.houseRules?.message}
          hint="One rule per line"
        >
          <Textarea
            id="property-rules"
            className="min-h-32"
            invalid={Boolean(errors.houseRules)}
            {...register("houseRules")}
          />
        </Field>

        <section className="rounded-card border border-line bg-canvas/40 p-4">
          <h3 className="text-xs font-semibold text-ink">
            Manual access release conditions
          </h3>
          <p className="mt-1 text-[11px] leading-5 text-muted">
            These conditions are advisory in this prototype. A production
            backend must enforce them before releasing access details.
          </p>
          <div className="mt-4 space-y-4">
            <Switch
              label="Require submitted registration"
              description="The guest form must be submitted before access is released."
              {...register("requireRegistrationSubmitted")}
            />
            <Switch
              label="Require staff ID review"
              description="An administrator must approve the submitted identification."
              {...register("requireIdentityReviewed")}
            />
            <Switch
              label="Require cleared payment"
              description="The booking balance must be settled."
              {...register("requirePaymentCleared")}
            />
            <Field
              label="Hours before arrival"
              htmlFor="property-hours"
              error={errors.hoursBeforeArrival?.message}
              hint="Zero releases access immediately when other conditions pass"
            >
              <Input
                id="property-hours"
                type="number"
                min={0}
                max={168}
                className="w-32"
                invalid={Boolean(errors.hoursBeforeArrival)}
                {...register("hoursBeforeArrival", { valueAsNumber: true })}
              />
            </Field>
          </div>
        </section>
      </form>
    </Dialog>
  );
}
