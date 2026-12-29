"use client";

import { formatAccessPolicySummary } from "@/components/properties/access-policy-summary";
import { useAppData } from "@/components/providers/app-data-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/form-controls";
import { Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import type { Property } from "@/controllers/domain-types";
import { zodResolver } from "@hookform/resolvers/zod";
import { Save } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

const propertySchema = z.object({
  managerName: z.string().trim().min(2, "Enter the manager's name."),
  managerPhone: z.string().trim().min(7, "Enter a reachable phone number."),
  checkInTime: z.string().regex(/^\d{2}:\d{2}$/, "Use 24-hour HH:MM format."),
  checkOutTime: z.string().regex(/^\d{2}:\d{2}$/, "Use 24-hour HH:MM format."),
  houseRules: z.string().trim().optional().default(""),
  requireRegistrationSubmitted: z.boolean(),
  requireIdentityReviewed: z.boolean(),
  requirePaymentCleared: z.boolean(),
  hoursBeforeArrival: z
    .number({ error: "Enter a number of hours." })
    .int("Use whole hours.")
    .min(0, "Use zero or more hours.")
    .max(168, "Use 168 hours or fewer."),
});

type PropertyFormInput = z.input<typeof propertySchema>;
type PropertyFormValues = z.output<typeof propertySchema>;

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
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<PropertyFormInput, unknown, PropertyFormValues>({
    resolver: zodResolver(propertySchema),
    mode: "onBlur",
    defaultValues: valuesFromProperty(property),
  });

  const wasOpenRef = useRef(false);
  const lastPropertyIdRef = useRef(property.id);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    const propertyChanged = property.id !== lastPropertyIdRef.current;
    wasOpenRef.current = open;
    lastPropertyIdRef.current = property.id;
    if (open && (justOpened || propertyChanged)) {
      reset(valuesFromProperty(property));
    }
  }, [open, property, reset]);

  const [rawReqReg, rawReqId, rawReqPay, rawHours] = useWatch({
    control,
    name: [
      "requireRegistrationSubmitted",
      "requireIdentityReviewed",
      "requirePaymentCleared",
      "hoursBeforeArrival",
    ],
  });

  const watchedReqReg = rawReqReg ?? true;
  const watchedReqId = rawReqId ?? true;
  const watchedReqPay = rawReqPay ?? true;
  const watchedHours = rawHours ?? 0;

  const requestClose = () => {
    if (confirmDiscardOpen || isSubmitting) {
      return;
    }
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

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
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        title={`Edit ${property.name}`}
        titleClassName="font-heading text-xl font-normal"
        headerMeta={
          <span className="text-[11px] text-muted">
            Required fields marked with <span className="text-danger">*</span>
          </span>
        }
        description="Update contact details, house rules, and manual access release conditions."
        size="lg"
        bodyClassName="overflow-y-auto p-0"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={requestClose}>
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
          className="divide-y divide-line"
        >
          <section className="space-y-4 px-5 py-5 sm:px-6">
            <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Operations &amp; contact
            </h3>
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
              error={errors.houseRules?.message}
              hint="Optional · one rule per line"
            >
              <Textarea
                id="property-rules"
                className="min-h-28"
                invalid={Boolean(errors.houseRules)}
                {...register("houseRules")}
              />
            </Field>
          </section>

          <section className="space-y-4 px-5 py-5 sm:px-6">
            <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Access release conditions
            </h3>
            <Alert tone="info" className="text-xs leading-5">
              {formatAccessPolicySummary(
                {
                  requireRegistrationSubmitted: watchedReqReg,
                  requireIdentityReviewed: watchedReqId,
                  requirePaymentCleared: watchedReqPay,
                  hoursBeforeArrival: watchedHours,
                },
                "Current policy",
              )}
            </Alert>
            <div className="space-y-4 rounded-control border border-line bg-canvas/40 p-4">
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
                  className="w-32 tabular-nums"
                  invalid={Boolean(errors.hoursBeforeArrival)}
                  {...register("hoursBeforeArrival", { valueAsNumber: true })}
                />
              </Field>
            </div>
          </section>
        </form>
      </Dialog>

      <ConfirmationDialog
        open={open && confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          reset(valuesFromProperty(property));
          onClose();
        }}
        title="Discard unsaved changes?"
        description={`You have unsaved edits for ${property.name}. Closing now will discard them.`}
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        tone="danger"
      >
        <p className="text-xs leading-5 text-muted">
          Existing property settings will remain unchanged.
        </p>
      </ConfirmationDialog>
    </>
  );
}
