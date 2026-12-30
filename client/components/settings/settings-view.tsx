"use client";

import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { HostOrganizationSettings } from "@/components/settings/host-organization-settings";
import { StaffProfileSettings } from "@/components/settings/staff-profile-settings";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/form-controls";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";
import { userFacingError } from "@/lib/api-error";
import { cn } from "@/lib/cn";
import { isStrictEmail, isStrictInternationalPhone } from "@/lib/phone";
import type { AppData } from "@/controllers/domain-types";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const settingsNavGroups: ReadonlyArray<{
  label: string;
  items: ReadonlyArray<{ id: string; label: string }>;
}> = [
  {
    label: "Account & workspace",
    items: [
      { id: "staff-profile", label: "Staff profile" },
      { id: "host-brand", label: "Host brand" },
      { id: "team-access", label: "Team access" },
    ],
  },
  {
    label: "Portfolio & policies",
    items: [
      { id: "portfolio-profile", label: "Portfolio profile" },
      { id: "check-in-policy", label: "Check-in policy" },
      { id: "booking-payments", label: "Booking & payments" },
      { id: "notifications", label: "Notifications" },
    ],
  },
];

const allNavItems = settingsNavGroups.flatMap((group) => group.items);

const settingsSchema = z
  .object({
    propertyName: z.string().trim().min(2, "Enter a portfolio name."),
    supportEmail: z
      .string()
      .trim()
      .toLowerCase()
      .refine(
        (value) => value === "" || isStrictEmail(value),
        "Enter a valid support email (e.g. support@domain.com).",
      ),
    supportPhone: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || isStrictInternationalPhone(value),
        "Use country code + digits (e.g. +63 917 555 0101).",
      ),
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
      .min(0, "Deposit value cannot be negative.")
      .max(1_000_000, "Deposit value cannot exceed 1,000,000."),
    holdMinutes: z
      .number({ error: "Enter a hold duration." })
      .int("Use whole minutes.")
      .min(5, "Use at least 5 minutes.")
      .max(120, "Use 120 minutes or fewer."),
    minimumHours: z
      .number({ error: "Enter a minimum booking duration." })
      .int("Use whole hours.")
      .min(1, "Use at least 1 hour.")
      .max(24, "Use 24 hours or fewer."),
    taxRatePercent: z
      .number({ error: "Enter a tax rate." })
      .min(0, "Tax cannot be negative.")
      .max(40, "Use 40% or less."),
    cancellationPolicy: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || value.length >= 20,
        "Describe the cancellation policy in at least 20 characters (or leave blank).",
      ),
  })
  .superRefine((values, ctx) => {
    if (values.depositPolicy === "percentage" && values.depositValue > 100) {
      ctx.addIssue({
        code: "custom",
        path: ["depositValue"],
        message: "Percentage deposit cannot exceed 100%.",
      });
    }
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
    minimumHours: settings.minimumHours,
    taxRatePercent: settings.taxRatePercent,
    cancellationPolicy: settings.cancellationPolicy,
  };
}

function SettingsSkeleton() {
  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy="true"
      aria-label="Loading settings"
    >
      <PageHeader variant="full-bleed" eyebrow="Workspace" title="Settings" />
      <div className="flex flex-1 flex-col lg:flex-row">
        <div className="w-full shrink-0 border-b border-line bg-canvas px-5 py-6 lg:w-[216px] lg:border-r lg:border-b-0">
          <p className="mb-3 px-2.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-muted">
            Settings
          </p>
          <div className="space-y-1.5 px-2.5 text-sm">
            {[
              "Host brand",
              "Team access",
              "Booking policies",
              "Staff profile",
            ].map((item) => (
              <div key={item} className="py-1 text-muted">
                {item}
              </div>
            ))}
          </div>
        </div>
        <div className="flex-1 bg-surface px-6 py-7 sm:px-8">
          <div className="max-w-2xl space-y-5">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                Workspace configuration
              </p>
              <Skeleton as="div" className="font-heading text-xl font-normal">
                Host settings and policies
              </Skeleton>
            </div>
            <div className="space-y-3 rounded-card border border-line bg-canvas/40 p-5">
              <Skeleton as="div" className="block text-sm leading-relaxed">
                Loading workspace profile, booking rules, and team permissions.
              </Skeleton>
              <Skeleton as="div" className="block text-xs leading-relaxed">
                Hold duration, minimum stay hours, tax rate, and cancellation
                policy.
              </Skeleton>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PortfolioPoliciesForm({
  settings,
  updateSettings,
}: {
  settings: AppData["settings"];
  updateSettings: (patch: Partial<AppData["settings"]>) => Promise<void>;
}) {
  const { toast } = useToast();
  const { isOwner, isLoading: roleLoading } = useActiveOrganizationRole();
  const canEditPolicies = isOwner;
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    mode: "onBlur",
    defaultValues: valuesFromSettings(settings),
  });

  useEffect(() => {
    reset(valuesFromSettings(settings));
  }, [settings, reset]);

  const onSubmit = handleSubmit(
    async (values) => {
      if (!canEditPolicies) {
        return;
      }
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
    },
    () => {
      toast.error("Check highlighted settings fields", {
        description: "Fix any validation errors above before saving.",
      });
    },
  );

  const discardChanges = () => {
    reset(valuesFromSettings(settings));
    toast.info("Changes discarded", {
      description: "The last saved settings were restored in this form.",
    });
  };

  return (
    <>
      <form
        id="settings-form"
        onSubmit={onSubmit}
        noValidate
        className="divide-y divide-line"
      >
        {!roleLoading && !canEditPolicies ? (
          <div className="px-6 pt-6 sm:px-8">
            <div className="max-w-2xl">
              <Alert tone="info">
                Only hosts can modify portfolio policies, deposit rules, taxes,
                and notification preferences. You are viewing these settings in
                read-only mode.
              </Alert>
            </div>
          </div>
        ) : null}
        <fieldset
          disabled={!canEditPolicies}
          className="m-0 min-w-0 divide-y divide-line border-0 p-0"
        >
          <section
            id="portfolio-profile"
            aria-labelledby="portfolio-profile-heading"
            className="scroll-mt-20 px-6 py-7 sm:px-8"
          >
            <div className="flex max-w-2xl flex-col gap-5">
              <div>
                <p className="mb-1 font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
                  Guest-facing
                </p>
                <h2
                  id="portfolio-profile-heading"
                  className="font-heading text-xl font-normal text-ink"
                >
                  Portfolio profile
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Contact details shared with guests in pre-arrival and check-in
                  messages.
                </p>
              </div>

              <div className="flex flex-col gap-4">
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
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Support email"
                    htmlFor="settings-support-email"
                    hint="Optional"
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
                    hint="Optional"
                    error={errors.supportPhone?.message}
                  >
                    <Input
                      id="settings-support-phone"
                      invalid={Boolean(errors.supportPhone)}
                      {...register("supportPhone")}
                    />
                  </Field>
                </div>
              </div>
            </div>
          </section>

          <section
            id="check-in-policy"
            aria-labelledby="check-in-policy-heading"
            className="scroll-mt-20 px-6 py-7 sm:px-8"
          >
            <div className="flex max-w-2xl flex-col gap-5">
              <div>
                <p className="mb-1 font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
                  Operations
                </p>
                <h2
                  id="check-in-policy-heading"
                  className="font-heading text-xl font-normal text-ink"
                >
                  Check-in policy
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Registration requirements, access release rules, and reminder
                  cadence.
                </p>
              </div>

              <div className="flex flex-col gap-5">
                <Switch
                  label="Require ID upload"
                  description="Ask guests for identification during registration."
                  {...register("requireIdUpload")}
                />
                <Switch
                  label="Auto-release access"
                  description="When enabled, eligible stays can be released without a manual desk action once server rules allow it."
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
                <p className="border-l-2 border-line bg-canvas/70 px-3.5 py-2.5 text-xs leading-5 text-muted">
                  Access is only released when staff approve identity, confirm
                  arrival, and satisfy each property&apos;s release conditions.
                  The API enforces invalid transitions with HTTP 409 responses.
                </p>
              </div>
            </div>
          </section>

          <section
            id="booking-payments"
            aria-labelledby="booking-payments-heading"
            className="scroll-mt-20 px-6 py-7 sm:px-8"
          >
            <div className="flex max-w-2xl flex-col gap-5">
              <div>
                <p className="mb-1 font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
                  Public website
                </p>
                <h2
                  id="booking-payments-heading"
                  className="font-heading text-xl font-normal text-ink"
                >
                  Booking &amp; payments
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Deposit rules, temporary holds, taxes, and public cancellation
                  terms.
                </p>
              </div>

              <div className="flex flex-col gap-4">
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
                      min={0}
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
                    label="Minimum booking hours"
                    htmlFor="settings-minimum-hours"
                    required
                    error={errors.minimumHours?.message}
                    hint="Guests must book at least this many consecutive hours. Defaults to 4 hours; choose 24 hours for full-day stays."
                  >
                    <Input
                      id="settings-minimum-hours"
                      type="number"
                      min={1}
                      max={24}
                      step={1}
                      invalid={Boolean(errors.minimumHours)}
                      {...register("minimumHours", { valueAsNumber: true })}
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
                  hint="Optional · at least 20 characters when provided"
                  error={errors.cancellationPolicy?.message}
                >
                  <Textarea
                    id="settings-cancellation-policy"
                    invalid={Boolean(errors.cancellationPolicy)}
                    {...register("cancellationPolicy")}
                  />
                </Field>
                <p className="border-l-2 border-line bg-canvas/70 px-3.5 py-2.5 text-xs leading-5 text-muted">
                  These values apply to new public bookings only. Confirmed
                  reservations keep the pricing and payment snapshot taken at
                  booking time.
                </p>
              </div>
            </div>
          </section>

          <section
            id="notifications"
            aria-labelledby="notifications-heading"
            className="scroll-mt-20 px-6 py-7 sm:px-8"
          >
            <div className="flex max-w-2xl flex-col gap-5">
              <div>
                <p className="mb-1 font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
                  Local preferences
                </p>
                <h2
                  id="notifications-heading"
                  className="font-heading text-xl font-normal text-ink"
                >
                  Notifications
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Choose which operational events appear in your activity feed.
                </p>
              </div>

              <div className="flex flex-col gap-4">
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
              </div>
            </div>
          </section>
        </fieldset>
      </form>

      {canEditPolicies && isDirty ? (
        <section
          aria-label="Unsaved settings changes"
          className="sticky bottom-0 z-10 border-t border-line bg-canvas px-6 py-3.5 sm:px-8"
        >
          <div className="flex max-w-2xl flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="size-1.5 shrink-0 rounded-full bg-primary"
                aria-hidden
              />
              <span className="text-xs font-medium text-ink">
                Unsaved changes in Portfolio &amp; policies
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={discardChanges}
                disabled={isSubmitting}
                className="h-8 cursor-pointer rounded-control px-2.5 text-xs font-medium text-muted transition-colors hover:text-ink disabled:opacity-50"
              >
                Reset form
              </button>
              <button
                type="submit"
                form="settings-form"
                disabled={isSubmitting}
                className="inline-flex h-8 cursor-pointer items-center rounded-control bg-ink px-4 text-xs font-medium whitespace-nowrap text-surface transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isSubmitting ? "Saving…" : "Save settings"}
              </button>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}

export function SettingsView() {
  const { data, ready, updateSettings } = useAppData();
  const { isStaffOnly } = useActiveOrganizationRole();
  const visibleNavGroups = isStaffOnly
    ? settingsNavGroups.slice(0, 1)
    : settingsNavGroups;
  const visibleNavItems = visibleNavGroups.flatMap((group) => group.items);
  const [activeSection, setActiveSection] = useState<string>("staff-profile");
  const sectionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const container = sectionsRef.current;
    if (!container) {
      return;
    }
    const observed = new Set<HTMLElement>();
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .toSorted(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          );
        if (visible[0]?.target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: "-96px 0px -65% 0px", threshold: 0 },
    );

    const syncObserved = () => {
      const current = new Set(
        allNavItems
          .map((item) => document.getElementById(item.id))
          .filter((el): el is HTMLElement => el !== null),
      );
      for (const el of observed) {
        if (!current.has(el)) {
          observer.unobserve(el);
          observed.delete(el);
        }
      }
      for (const el of current) {
        if (!observed.has(el)) {
          observer.observe(el);
          observed.add(el);
        }
      }
    };

    syncObserved();
    const mutationObserver = new MutationObserver(syncObserved);
    mutationObserver.observe(container, { childList: true, subtree: true });
    const handleWindowScroll = () => {
      if (
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 16
      ) {
        const lastObserved = [...observed].at(-1);
        if (lastObserved?.id) {
          setActiveSection(lastObserved.id);
        }
      }
    };
    window.addEventListener("scroll", handleWindowScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleWindowScroll);
      mutationObserver.disconnect();
      observer.disconnect();
    };
  }, [ready]);

  if (!ready) {
    return <SettingsSkeleton />;
  }

  return (
    <div className="flex flex-1 flex-col bg-canvas">
      <PageHeader variant="full-bleed" eyebrow="System" title="Settings" />

      <div className="flex flex-1 flex-col lg:flex-row">
        <aside
          aria-label="Settings sections"
          className="w-full shrink-0 border-b border-line bg-canvas lg:w-[216px] lg:border-r lg:border-b-0"
        >
          <nav
            aria-label="Settings section links"
            className="flex items-center gap-5 overflow-x-auto overflow-y-hidden px-6 sm:px-7 lg:hidden scrollbar-thin"
          >
            {visibleNavItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  aria-current={active ? "location" : undefined}
                  onClick={() => setActiveSection(item.id)}
                  className={cn(
                    "relative shrink-0 py-3 text-xs whitespace-nowrap transition-colors",
                    "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:transition-colors",
                    active
                      ? "font-semibold text-ink after:bg-primary"
                      : "text-muted hover:text-ink after:bg-transparent",
                  )}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <nav
            aria-label="Settings section directory"
            className="hidden flex-col gap-7 px-5 py-6 lg:sticky lg:top-[var(--m-header-height)] lg:flex"
          >
            {visibleNavGroups.map((group) => (
              <div key={group.label} className="flex flex-col gap-2">
                <span className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                  {group.label}
                </span>
                <div className="flex flex-col gap-1">
                  {group.items.map((item) => {
                    const active = activeSection === item.id;
                    return (
                      <a
                        key={item.id}
                        href={`#${item.id}`}
                        aria-current={active ? "location" : undefined}
                        onClick={() => setActiveSection(item.id)}
                        className={cn(
                          "border-l-2 py-1 pl-2.5 text-[13px] transition-colors",
                          active
                            ? "border-primary font-medium text-primary"
                            : "border-transparent text-muted hover:text-ink",
                        )}
                      >
                        {item.label}
                      </a>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        <div
          ref={sectionsRef}
          className="flex min-w-0 flex-1 flex-col bg-surface"
        >
          <div className="divide-y divide-line">
            <StaffProfileSettings />
            {!isStaffOnly ? <HostOrganizationSettings /> : null}
            {!isStaffOnly ? (
              <PortfolioPoliciesForm
                settings={data.settings}
                updateSettings={updateSettings}
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
