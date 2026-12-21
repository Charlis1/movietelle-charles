"use client";

import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/form-controls";
import { Input, Select, Textarea } from "@/components/ui/input";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import type { AppData } from "@/types/domain";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  BellRing,
  Building2,
  CreditCard,
  KeyRound,
  Save,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const settingsSchema = z.object({
  propertyName: z.string().trim().min(2, "Enter a portfolio name."),
  supportEmail: z.email("Enter a valid support email."),
  supportPhone: z.string().trim().min(7, "Enter a reachable support number."),
  requireIdUpload: z.boolean(),
  autoReleaseAccess: z.boolean(),
  registrationReminderHours: z
    .number({ error: "Enter a number of hours." })
    .int("Use whole hours.")
    .min(0, "Use zero or more hours.")
    .max(168, "Use 168 hours or fewer."),
  checkOutReminderHours: z
    .number({ error: "Enter a number of hours." })
    .int("Use whole hours.")
    .min(0, "Use zero or more hours.")
    .max(72, "Use 72 hours or fewer."),
  notifications: z.object({
    newRegistration: z.boolean(),
    arrival: z.boolean(),
    payment: z.boolean(),
    housekeeping: z.boolean(),
  }),
  depositPolicy: z.enum(["percentage", "fixed"]),
  depositValue: z
    .number({ error: "Enter a deposit value." })
    .min(1, "Use a deposit value above zero."),
  holdMinutes: z
    .number({ error: "Enter a hold duration." })
    .int("Use whole minutes.")
    .min(5, "Use at least 5 minutes.")
    .max(120, "Use 120 minutes or fewer."),
  taxRatePercent: z
    .number({ error: "Enter a tax rate." })
    .min(0, "Tax cannot be negative.")
    .max(40, "Use 40% or less."),
  cancellationPolicy: z
    .string()
    .trim()
    .min(20, "Describe the cancellation policy in at least 20 characters."),
});

type SettingsFormValues = z.infer<typeof settingsSchema>;

function valuesFromSettings(settings: AppData["settings"]): SettingsFormValues {
  return {
    propertyName: settings.propertyName,
    supportEmail: settings.supportEmail,
    supportPhone: settings.supportPhone,
    requireIdUpload: settings.requireIdUpload,
    autoReleaseAccess: settings.autoReleaseAccess,
    registrationReminderHours: settings.registrationReminderHours,
    checkOutReminderHours: settings.checkOutReminderHours,
    notifications: { ...settings.notifications },
    depositPolicy: settings.depositPolicy,
    depositValue: settings.depositValue,
    holdMinutes: settings.holdMinutes,
    taxRatePercent: settings.taxRatePercent,
    cancellationPolicy: settings.cancellationPolicy,
  };
}

export function SettingsView() {
  const { data, ready, updateSettings } = useAppData();
  const { toast } = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    mode: "onBlur",
    defaultValues: valuesFromSettings(data.settings),
  });

  useEffect(() => {
    if (ready) {
      reset(valuesFromSettings(data.settings));
    }
  }, [ready, data.settings, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await updateSettings(values);
      reset(values);
      toast.success("Settings saved", {
        description: "Portfolio settings were updated.",
      });
    } catch (error) {
      toast.error("Could not save settings", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  const discardChanges = () => {
    reset(valuesFromSettings(data.settings));
    toast.info("Changes discarded", {
      description: "The last saved settings were restored in this form.",
    });
  };

  if (!ready) {
    return <PageSkeleton />;
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="System"
        title="Settings"
        description="Configure portfolio contact details, registration policy, reminders, and notification preferences."
        actions={
          <>
            {isDirty ? <Badge tone="warning">Unsaved changes</Badge> : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={discardChanges}
              disabled={!isDirty}
            >
              Reset form
            </Button>
            <Button
              type="submit"
              form="settings-form"
              size="sm"
              loading={isSubmitting}
              disabled={!isDirty}
            >
              <Save className="size-3.5" aria-hidden />
              Save settings
            </Button>
          </>
        }
      />

      <form
        id="settings-form"
        onSubmit={onSubmit}
        noValidate
        className="grid items-start gap-5 lg:grid-cols-2"
      >
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="size-4 text-primary" aria-hidden />
              Portfolio profile
            </CardTitle>
            <Badge tone="neutral">Guest-facing</Badge>
          </CardHeader>
          <CardBody className="flex flex-col gap-4">
            <Field
              label="Portfolio name"
              htmlFor="settings-property-name"
              required
              error={errors.propertyName?.message}
            >
              <Input
                id="settings-property-name"
                invalid={Boolean(errors.propertyName)}
                {...register("propertyName")}
              />
            </Field>
            <Field
              label="Support email"
              htmlFor="settings-support-email"
              required
              error={errors.supportEmail?.message}
            >
              <Input
                id="settings-support-email"
                type="email"
                invalid={Boolean(errors.supportEmail)}
                {...register("supportEmail")}
              />
            </Field>
            <Field
              label="Support phone"
              htmlFor="settings-support-phone"
              required
              error={errors.supportPhone?.message}
            >
              <Input
                id="settings-support-phone"
                invalid={Boolean(errors.supportPhone)}
                {...register("supportPhone")}
              />
            </Field>
            <p className="rounded-control bg-canvas px-3 py-2.5 text-xs leading-5 text-muted">
              These details are shown as prototype support channels. No email or
              SMS is sent by the frontend.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-4 text-primary" aria-hidden />
              Check-in policy
            </CardTitle>
            <Badge tone="warning">Prototype only</Badge>
          </CardHeader>
          <CardBody className="flex flex-col gap-5">
            <Switch
              label="Require ID upload"
              description="Ask guests for identification during registration."
              {...register("requireIdUpload")}
            />
            <Switch
              label="Auto-release access"
              description="Saved preference only. This prototype always requires staff confirmation; no automatic release is wired."
              {...register("autoReleaseAccess")}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Registration reminder (hours)"
                htmlFor="settings-registration-reminder"
                required
                error={errors.registrationReminderHours?.message}
              >
                <Input
                  id="settings-registration-reminder"
                  type="number"
                  min={0}
                  max={168}
                  invalid={Boolean(errors.registrationReminderHours)}
                  {...register("registrationReminderHours", {
                    valueAsNumber: true,
                  })}
                />
              </Field>
              <Field
                label="Check-out reminder (hours)"
                htmlFor="settings-checkout-reminder"
                required
                error={errors.checkOutReminderHours?.message}
              >
                <Input
                  id="settings-checkout-reminder"
                  type="number"
                  min={0}
                  max={72}
                  invalid={Boolean(errors.checkOutReminderHours)}
                  {...register("checkOutReminderHours", {
                    valueAsNumber: true,
                  })}
                />
              </Field>
            </div>
            <p className="rounded-control bg-canvas px-3 py-2.5 text-xs leading-5 text-muted">
              Frontend preferences never authorize access. Property release
              conditions, identity review, and arrival confirmation remain
              separate gates enforced by the future API.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="size-4 text-primary" aria-hidden />
              Booking &amp; payments
            </CardTitle>
            <Badge tone="neutral">Public website</Badge>
          </CardHeader>
          <CardBody className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Deposit type"
                htmlFor="settings-deposit-policy"
                required
                error={errors.depositPolicy?.message}
              >
                <Select
                  id="settings-deposit-policy"
                  invalid={Boolean(errors.depositPolicy)}
                  {...register("depositPolicy")}
                >
                  <option value="percentage">Percentage of total</option>
                  <option value="fixed">Fixed amount</option>
                </Select>
              </Field>
              <Field
                label="Deposit value"
                htmlFor="settings-deposit-value"
                required
                error={errors.depositValue?.message}
                hint="Percent for percentage deposits, pesos for fixed."
              >
                <Input
                  id="settings-deposit-value"
                  type="number"
                  min={1}
                  invalid={Boolean(errors.depositValue)}
                  {...register("depositValue", { valueAsNumber: true })}
                />
              </Field>
              <Field
                label="Hold duration (minutes)"
                htmlFor="settings-hold-minutes"
                required
                error={errors.holdMinutes?.message}
                hint="Temporary inventory hold before payment."
              >
                <Input
                  id="settings-hold-minutes"
                  type="number"
                  min={5}
                  max={120}
                  invalid={Boolean(errors.holdMinutes)}
                  {...register("holdMinutes", { valueAsNumber: true })}
                />
              </Field>
              <Field
                label="Taxes & fees (%)"
                htmlFor="settings-tax-rate"
                required
                error={errors.taxRatePercent?.message}
                hint="Applied to the room subtotal for new bookings."
              >
                <Input
                  id="settings-tax-rate"
                  type="number"
                  min={0}
                  max={40}
                  step={0.1}
                  invalid={Boolean(errors.taxRatePercent)}
                  {...register("taxRatePercent", { valueAsNumber: true })}
                />
              </Field>
            </div>
            <Field
              label="Cancellation policy"
              htmlFor="settings-cancellation-policy"
              required
              error={errors.cancellationPolicy?.message}
            >
              <Textarea
                id="settings-cancellation-policy"
                invalid={Boolean(errors.cancellationPolicy)}
                {...register("cancellationPolicy")}
              />
            </Field>
            <p className="rounded-control bg-canvas px-3 py-2.5 text-xs leading-5 text-muted">
              These values apply to new public bookings only. Confirmed
              reservations keep the pricing and payment snapshot taken at
              booking time.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BellRing className="size-4 text-primary" aria-hidden />
              Notifications
            </CardTitle>
            <Badge tone="neutral">Local preferences</Badge>
          </CardHeader>
          <CardBody className="flex flex-col gap-4">
            <Switch
              label="New registration"
              description="Show a notification when a guest submits the form."
              {...register("notifications.newRegistration")}
            />
            <Switch
              label="Arrivals"
              description="Highlight arrivals in the activity feed."
              {...register("notifications.arrival")}
            />
            <Switch
              label="Payments"
              description="Highlight payment records in the activity feed."
              {...register("notifications.payment")}
            />
            <Switch
              label="Housekeeping"
              description="Highlight room readiness and task updates."
              {...register("notifications.housekeeping")}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" aria-hidden />
              Prototype boundaries
            </CardTitle>
          </CardHeader>
          <CardBody className="flex flex-col gap-3 text-xs leading-5 text-muted">
            <p className="flex items-start gap-2">
              <TriangleAlert
                className="mt-0.5 size-3.5 shrink-0 text-warning"
                aria-hidden
              />
              Registration submission, identity approval, manual access release,
              and arrival confirmation are separate events.
            </p>
            <p className="flex items-start gap-2">
              <TriangleAlert
                className="mt-0.5 size-3.5 shrink-0 text-warning"
                aria-hidden
              />
              Self check-in starts with a booking lookup; it never grants access
              on their own.
            </p>
            <p className="flex items-start gap-2">
              <TriangleAlert
                className="mt-0.5 size-3.5 shrink-0 text-warning"
                aria-hidden
              />
              Client-side validation is illustrative only. Authorization belongs
              in the future Express backend.
            </p>
          </CardBody>
        </Card>
      </form>
    </div>
  );
}
