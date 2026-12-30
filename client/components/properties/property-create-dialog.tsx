"use client";

import { formatAccessPolicySummary } from "@/components/properties/access-policy-summary";
import { useAppData } from "@/components/providers/app-data-provider";
import { Alert } from "@/components/ui/alert";
import { AmenityChipGroup } from "@/components/ui/amenity-chip-group";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/form-controls";
import { Input, Textarea } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/number-stepper";
import { PhoneInput } from "@/components/ui/phone-input";
import { useToast } from "@/components/ui/toast";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { userFacingError } from "@/lib/api-error";
import { cn } from "@/lib/cn";
import { isStrictInternationalPhone, isStrictPersonName } from "@/lib/phone";
import { slugifyName, uniqueSlug } from "@/lib/slug";
import type { Property, Room, RoomType } from "@/controllers/domain-types";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

const PROPERTY_AMENITY_OPTIONS = [
  "Wi-Fi",
  "Air conditioning",
  "Self check-in",
  "Workspace",
  "Kitchenette",
  "Balcony",
  "Parking",
] as const;

type SectionId = "identity" | "operations" | "access";

const DEFAULT_PROPERTY_ACCENT = "#5c1a26";

const propertyCreateSchema = z.object({
  name: z.string().trim().min(2, "Enter a property name."),
  city: z.string().trim().min(2, "Enter a city."),
  province: z.string().trim().optional().default(""),
  address: z.string().trim().min(4, "Enter the street address."),
  description: z
    .string()
    .trim()
    .min(12, "Add a guest-facing description (at least 12 characters)."),
  amenities: z
    .array(z.string())
    .min(1, "Select at least one amenity.")
    .default([]),
  managerName: z
    .string()
    .trim()
    .min(2, "Enter the manager's name.")
    .refine(isStrictPersonName, "Enter a valid name using letters only."),
  managerPhone: z
    .string()
    .trim()
    .refine(
      isStrictInternationalPhone,
      "Use country code + digits (e.g. +63 917 555 0101 or +1 415 555 0199).",
    ),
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
  firstRoomTypeName: z.string().trim().optional().default(""),
  firstRoomRate: z.number().min(0).optional().default(0),
  firstRoomCapacity: z.number().int().min(1).max(20).optional().default(2),
  firstRoomNumber: z.string().trim().optional().default(""),
});

type PropertyCreateInput = z.input<typeof propertyCreateSchema>;
type PropertyCreateValues = z.output<typeof propertyCreateSchema>;

const defaultValues: PropertyCreateValues = {
  name: "",
  city: "",
  province: "",
  address: "",
  description: "",
  amenities: ["Wi-Fi", "Air conditioning", "Self check-in"],
  managerName: "",
  managerPhone: "",
  checkInTime: "15:00",
  checkOutTime: "11:00",
  houseRules: "No smoking indoors\nQuiet hours after 22:00",
  requireRegistrationSubmitted: true,
  requireIdentityReviewed: true,
  requirePaymentCleared: true,
  hoursBeforeArrival: 24,
  firstRoomTypeName: "",
  firstRoomRate: 0,
  firstRoomCapacity: 2,
  firstRoomNumber: "",
};

export function PropertyCreateDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { data, upsertProperty, upsertRoomType, upsertRoom } = useAppData();
  const { toast } = useToast();
  const router = useRouter();
  const deskHref = useHostDeskHref();
  const [activeSection, setActiveSection] = useState<SectionId>("identity");
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<SectionId, HTMLElement | null>>({
    identity: null,
    operations: null,
    access: null,
  });

  const usedSlugs = useMemo(
    () => new Set(data.properties.map((property) => property.slug)),
    [data.properties],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<PropertyCreateInput, unknown, PropertyCreateValues>({
    resolver: zodResolver(propertyCreateSchema),
    mode: "onBlur",
    defaultValues,
  });

  useEffect(() => {
    if (open) {
      reset(defaultValues);
    }
  }, [open, reset]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!open || !container) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .toSorted(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          )[0];
        const id = visible?.target.getAttribute("data-section-id");
        if (id === "identity" || id === "operations" || id === "access") {
          setActiveSection(id);
        }
      },
      { root: container, rootMargin: "-12% 0px -65% 0px", threshold: 0 },
    );

    const nodes = Object.values(sectionRefs.current).filter(
      (node): node is HTMLElement => node !== null,
    );
    for (const node of nodes) {
      observer.observe(node);
    }
    return () => observer.disconnect();
  }, [open]);

  const [
    rawName,
    rawCity,
    rawAddress,
    rawDescription,
    rawAmenities,
    rawManagerName,
    rawManagerPhone,
    rawReqReg,
    rawReqId,
    rawReqPay,
    rawHours,
  ] = useWatch({
    control,
    name: [
      "name",
      "city",
      "address",
      "description",
      "amenities",
      "managerName",
      "managerPhone",
      "requireRegistrationSubmitted",
      "requireIdentityReviewed",
      "requirePaymentCleared",
      "hoursBeforeArrival",
    ],
  });

  const watchedName = rawName ?? "";
  const watchedCity = rawCity ?? "";
  const watchedAddress = rawAddress ?? "";
  const watchedDescription = rawDescription ?? "";
  const watchedAmenities = rawAmenities ?? [];
  const watchedManagerName = rawManagerName ?? "";
  const watchedManagerPhone = rawManagerPhone ?? "";
  const watchedReqReg = rawReqReg ?? true;
  const watchedReqId = rawReqId ?? true;
  const watchedReqPay = rawReqPay ?? true;
  const watchedHours = rawHours ?? 24;

  const identityMissingCount =
    (watchedName.trim().length < 2 ? 1 : 0) +
    (watchedCity.trim().length < 2 ? 1 : 0) +
    (watchedAddress.trim().length < 4 ? 1 : 0) +
    (watchedDescription.trim().length < 12 ? 1 : 0) +
    (watchedAmenities.length < 1 ? 1 : 0);
  const identityComplete = identityMissingCount === 0;
  const phoneValid = isStrictInternationalPhone(watchedManagerPhone);
  const operationsMissingCount =
    (watchedManagerName.trim().length < 2 ? 1 : 0) + (phoneValid ? 0 : 1);
  const operationsStatusLabel =
    watchedManagerName.trim().length < 2 && !phoneValid
      ? "Manager & phone required"
      : watchedManagerName.trim().length < 2
        ? "Manager name required"
        : !phoneValid
          ? "Valid phone required"
          : null;

  const scrollToSection = (sectionId: SectionId) => {
    setActiveSection(sectionId);
    sectionRefs.current[sectionId]?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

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
    const id = crypto.randomUUID();
    const baseSlug = slugifyName(values.name);
    const slug = uniqueSlug(baseSlug, usedSlugs);
    const accessId = crypto.randomUUID();
    try {
      const property: Property = {
        id,
        slug,
        name: values.name.trim(),
        city: values.city.trim(),
        province: values.province.trim(),
        address: values.address.trim(),
        description: values.description.trim(),
        accent: DEFAULT_PROPERTY_ACCENT,
        photos: [],
        amenities: values.amenities,
        houseRules: values.houseRules
          .split("\n")
          .map((rule) => rule.trim())
          .filter(Boolean),
        checkInTime: values.checkInTime,
        checkOutTime: values.checkOutTime,
        managerName: values.managerName.trim(),
        managerPhone: values.managerPhone.trim(),
        accessInstructions: [
          {
            id: accessId,
            type: "instructions",
            label: "Arrival",
            details:
              "Contact the property manager when you arrive. Update these steps on the property detail page.",
          },
        ],
        releaseConditions: {
          requireRegistrationSubmitted: values.requireRegistrationSubmitted,
          requireIdentityReviewed: values.requireIdentityReviewed,
          requirePaymentCleared: values.requirePaymentCleared,
          hoursBeforeArrival: values.hoursBeforeArrival,
        },
      };
      await upsertProperty(property);
      const hasFirstRoom =
        values.firstRoomTypeName.trim().length >= 2 &&
        values.firstRoomRate > 0 &&
        values.firstRoomNumber.trim().length >= 1;
      if (hasFirstRoom) {
        const roomTypeId = crypto.randomUUID();
        const roomType: RoomType = {
          id: roomTypeId,
          propertyId: property.id,
          name: values.firstRoomTypeName.trim(),
          description: `${values.firstRoomTypeName.trim()} at ${property.name}.`,
          bedConfiguration: "1 Queen bed",
          capacity: values.firstRoomCapacity || 2,
          sizeSqm: 28,
          baseRate: values.firstRoomRate,
          amenities: values.amenities,
          photos: [],
        };
        await upsertRoomType(roomType);
        const room: Room = {
          id: crypto.randomUUID(),
          propertyId: property.id,
          roomTypeId,
          name: values.firstRoomNumber.trim(),
          type: values.firstRoomTypeName.trim(),
          floor: "1",
          capacity: values.firstRoomCapacity || 2,
          ratePerNight: values.firstRoomRate,
          sizeSqm: 28,
          status: "ready",
          amenities: values.amenities,
          readinessNote: "",
          lastInspectedAt: new Date().toISOString(),
        };
        await upsertRoom(room);
        toast.success("Property and first room created", {
          description: `${property.name} is ready to submit for review.`,
        });
        reset(defaultValues);
        onClose();
        router.push(deskHref(`/admin/properties/${property.id}`));
        return;
      }
      toast.success("Property created", {
        description: `${property.name} is ready for rooms and bookings.`,
      });
      reset(defaultValues);
      onClose();
      const roomsUrl = `${deskHref("/rooms")}?addRoom=1&propertyId=${encodeURIComponent(property.id)}`;
      router.push(roomsUrl);
    } catch (error) {
      toast.error("Could not create property", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  const navItems: {
    id: SectionId;
    label: string;
    mobileLabel: string;
    meta: string;
    complete?: boolean;
  }[] = [
    {
      id: "identity",
      label: "Identity & location",
      mobileLabel: "Identity",
      meta: identityComplete ? "Done" : `${identityMissingCount} req`,
      complete: identityComplete,
    },
    {
      id: "operations",
      label: "Operations & contact",
      mobileLabel: "Operations",
      meta:
        operationsMissingCount === 0 ? "Done" : `${operationsMissingCount} req`,
      complete: operationsMissingCount === 0,
    },
    {
      id: "access",
      label: "Access release",
      mobileLabel: "Access release",
      meta: `${Number.isFinite(watchedHours) ? watchedHours : 0}h`,
    },
  ];

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        title="Add property"
        titleClassName="font-heading text-xl font-normal"
        headerMeta={
          <span className="text-[11px] text-muted">
            Required fields marked with <span className="text-danger">*</span>
          </span>
        }
        description="Start with essentials; optional details and photos can be refined later."
        size="xl"
        bodyClassName="flex flex-col overflow-hidden p-0 md:flex-row"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={requestClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="property-create-form"
              variant="primary"
              size="sm"
              loading={isSubmitting}
            >
              {isSubmitting ? "Creating…" : "Create property"}
              {!isSubmitting ? <Plus className="size-3.5" aria-hidden /> : null}
            </Button>
          </>
        }
      >
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-canvas/50 px-4 py-2 md:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={activeSection === item.id ? "step" : undefined}
              onClick={() => scrollToSection(item.id)}
              className={cn(
                "shrink-0 rounded-control px-2.5 py-1 text-xs font-medium transition-colors",
                activeSection === item.id
                  ? "bg-primary/10 text-primary"
                  : "text-muted hover:text-ink",
              )}
            >
              {item.mobileLabel}
            </button>
          ))}
        </div>

        <aside className="hidden w-56 shrink-0 flex-col justify-between border-r border-line bg-canvas/40 p-3 md:flex">
          <nav aria-label="Form sections" className="space-y-1">
            {navItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "step" : undefined}
                  onClick={() => scrollToSection(item.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-control border-l-2 px-3 py-2 text-left text-xs transition-colors",
                    active
                      ? "border-primary bg-primary/8 font-medium text-primary"
                      : "border-transparent text-muted hover:bg-canvas hover:text-ink",
                  )}
                >
                  <span className="truncate">{item.label}</span>
                  <span
                    className={cn(
                      "shrink-0 font-mono text-[10px]",
                      item.complete
                        ? "text-success"
                        : active
                          ? "text-primary"
                          : "text-muted",
                    )}
                  >
                    {item.meta}
                  </span>
                </button>
              );
            })}
          </nav>
          <p className="px-3 pb-1 text-[11px] leading-4 text-muted">
            Sections highlight as you scroll.
          </p>
        </aside>

        <div
          ref={scrollContainerRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-thin"
        >
          <form
            id="property-create-form"
            onSubmit={onSubmit}
            noValidate
            className="divide-y divide-line"
          >
            <section
              ref={(node) => {
                sectionRefs.current.identity = node;
              }}
              data-section-id="identity"
              className="space-y-4 px-5 py-5 sm:px-6"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                  Identity &amp; location
                </h3>
                {identityComplete ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    Essentials complete
                  </span>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Property name"
                  htmlFor="create-property-name"
                  required
                  error={errors.name?.message}
                  className="sm:col-span-2"
                >
                  <Input
                    id="create-property-name"
                    placeholder="Casa Solis Intramuros"
                    invalid={Boolean(errors.name)}
                    {...register("name")}
                  />
                </Field>
                <Field
                  label="City"
                  htmlFor="create-property-city"
                  required
                  error={errors.city?.message}
                >
                  <Input
                    id="create-property-city"
                    placeholder="Manila"
                    invalid={Boolean(errors.city)}
                    {...register("city")}
                  />
                </Field>
                <Field
                  label="Province / region"
                  htmlFor="create-property-province"
                  hint="Optional"
                  error={errors.province?.message}
                >
                  <Input
                    id="create-property-province"
                    placeholder="Metro Manila"
                    invalid={Boolean(errors.province)}
                    {...register("province")}
                  />
                </Field>
                <Field
                  label="Address"
                  htmlFor="create-property-address"
                  required
                  error={errors.address?.message}
                  className="sm:col-span-2"
                >
                  <Input
                    id="create-property-address"
                    placeholder="148 General Luna St, Intramuros"
                    invalid={Boolean(errors.address)}
                    {...register("address")}
                  />
                </Field>
              </div>

              <Field
                label="Amenities"
                hint="Select all that apply"
                error={errors.amenities?.message}
              >
                <Controller
                  control={control}
                  name="amenities"
                  render={({ field }) => (
                    <AmenityChipGroup
                      options={PROPERTY_AMENITY_OPTIONS}
                      selected={field.value ?? []}
                      onChange={field.onChange}
                    />
                  )}
                />
              </Field>

              <Field
                label="Description"
                htmlFor="create-property-description"
                hint="Optional"
                error={errors.description?.message}
              >
                <Textarea
                  id="create-property-description"
                  className="min-h-20"
                  placeholder="Boutique heritage suites inside historic Intramuros."
                  invalid={Boolean(errors.description)}
                  {...register("description")}
                />
              </Field>
            </section>

            <section
              ref={(node) => {
                sectionRefs.current.operations = node;
              }}
              data-section-id="operations"
              className="space-y-4 px-5 py-5 sm:px-6"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                  Operations &amp; contact
                </h3>
                {operationsStatusLabel ? (
                  <span className="text-[11px] font-medium text-warning">
                    {operationsStatusLabel}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    Complete
                  </span>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Manager name"
                  htmlFor="create-property-manager"
                  required
                  error={errors.managerName?.message}
                >
                  <Input
                    id="create-property-manager"
                    placeholder="Elena Ramos"
                    invalid={Boolean(errors.managerName)}
                    valid={
                      watchedManagerName.trim().length >= 2 &&
                      isStrictPersonName(watchedManagerName)
                    }
                    {...register("managerName")}
                  />
                </Field>
                <Field
                  label="Manager phone"
                  htmlFor="create-property-phone"
                  required
                  error={errors.managerPhone?.message}
                >
                  <Controller
                    control={control}
                    name="managerPhone"
                    render={({ field }) => (
                      <PhoneInput
                        id="create-property-phone"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        invalid={Boolean(errors.managerPhone)}
                      />
                    )}
                  />
                </Field>
                <Field
                  label="Check-in time"
                  htmlFor="create-property-checkin"
                  error={errors.checkInTime?.message}
                >
                  <Input
                    id="create-property-checkin"
                    type="time"
                    invalid={Boolean(errors.checkInTime)}
                    {...register("checkInTime")}
                  />
                </Field>
                <Field
                  label="Check-out time"
                  htmlFor="create-property-checkout"
                  error={errors.checkOutTime?.message}
                >
                  <Input
                    id="create-property-checkout"
                    type="time"
                    invalid={Boolean(errors.checkOutTime)}
                    {...register("checkOutTime")}
                  />
                </Field>
              </div>

              <Field
                label="House rules"
                htmlFor="create-property-rules"
                hint="Optional · one rule per line"
                error={errors.houseRules?.message}
              >
                <Textarea
                  id="create-property-rules"
                  className="min-h-24"
                  invalid={Boolean(errors.houseRules)}
                  {...register("houseRules")}
                />
              </Field>
            </section>

            <section
              ref={(node) => {
                sectionRefs.current.access = node;
              }}
              data-section-id="access"
              className="space-y-4 px-5 py-5 sm:px-6"
            >
              <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                Access release conditions
              </h3>

              <Alert tone="info" className="text-xs leading-5">
                {formatAccessPolicySummary({
                  requireRegistrationSubmitted: watchedReqReg,
                  requireIdentityReviewed: watchedReqId,
                  requirePaymentCleared: watchedReqPay,
                  hoursBeforeArrival: watchedHours,
                })}
              </Alert>

              <div className="space-y-3.5 rounded-control border border-line bg-canvas/40 p-4">
                <Switch
                  label="Require submitted registration"
                  {...register("requireRegistrationSubmitted")}
                />
                <Switch
                  label="Require staff ID review"
                  {...register("requireIdentityReviewed")}
                />
                <Switch
                  label="Require cleared payment"
                  {...register("requirePaymentCleared")}
                />
                <Field
                  label="Hours before arrival"
                  htmlFor="create-property-hours"
                  error={errors.hoursBeforeArrival?.message}
                >
                  <Input
                    id="create-property-hours"
                    type="number"
                    min={0}
                    max={168}
                    className="w-32 tabular-nums"
                    invalid={Boolean(errors.hoursBeforeArrival)}
                    {...register("hoursBeforeArrival", { valueAsNumber: true })}
                  />
                </Field>
              </div>
              <div className="rounded-control border border-line bg-canvas/50 p-4">
                <p className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                  First room &amp; rate (optional)
                </p>
                <p className="mt-1 text-xs text-muted">
                  Add your first room type and unit now to unlock marketplace
                  submission immediately.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field
                    label="Room type name"
                    htmlFor="create-first-room-type"
                  >
                    <Input
                      id="create-first-room-type"
                      placeholder="Deluxe Queen"
                      {...register("firstRoomTypeName")}
                    />
                  </Field>
                  <Field label="Room number" htmlFor="create-first-room-number">
                    <Input
                      id="create-first-room-number"
                      placeholder="101"
                      {...register("firstRoomNumber")}
                    />
                  </Field>
                  <Field
                    label="Nightly rate (PHP)"
                    htmlFor="create-first-room-rate"
                  >
                    <Input
                      id="create-first-room-rate"
                      type="number"
                      min={0}
                      step={50}
                      placeholder="3500"
                      {...register("firstRoomRate", { valueAsNumber: true })}
                    />
                  </Field>
                  <Field label="Max guests" htmlFor="create-first-room-cap">
                    <Controller
                      control={control}
                      name="firstRoomCapacity"
                      render={({ field }) => (
                        <NumberStepper
                          id="create-first-room-cap"
                          label="max guests"
                          value={field.value ?? 2}
                          min={1}
                          max={20}
                          onChange={field.onChange}
                        />
                      )}
                    />
                  </Field>
                </div>
              </div>
            </section>
          </form>
        </div>
      </Dialog>

      <ConfirmationDialog
        open={open && confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          reset(defaultValues);
          onClose();
        }}
        title="Discard unsaved property?"
        description="You have started filling out this property listing. Closing now will discard your changes."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        tone="danger"
      >
        <p className="text-xs leading-5 text-muted">
          Any details entered in this form will not be saved.
        </p>
      </ConfirmationDialog>
    </>
  );
}
