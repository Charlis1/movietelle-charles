"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { AmenityChipGroup } from "@/components/ui/amenity-chip-group";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/form-controls";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import { cn } from "@/lib/cn";
import type { Room, RoomStatus, RoomType } from "@/controllers/domain-types";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, CheckCircle2, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

type SectionId = "identity" | "pricing" | "housekeeping";

const ROOM_AMENITY_OPTIONS = [
  "Wi-Fi",
  "Air conditioning",
  "Workspace",
  "Balcony",
  "Kitchenette",
  "Smart TV",
] as const;

const INITIAL_STATUS_OPTIONS: {
  value: Extract<RoomStatus, "ready" | "cleaning" | "maintenance">;
  label: string;
}[] = [
  { value: "ready", label: "Ready" },
  { value: "cleaning", label: "Needs cleaning" },
  { value: "maintenance", label: "Out of service" },
];

const roomCreateSchema = z
  .object({
    propertyId: z.string().trim().min(1, "Choose a property."),
    name: z.string().trim().min(2, "Enter a room name."),
    type: z.string().trim().min(2, "Enter a room category."),
    floor: z.string().trim().optional().default(""),
    capacity: z
      .number({ error: "Enter a number of guests." })
      .int("Use whole guests.")
      .min(1, "Capacity must be at least one.")
      .max(20, "Capacity cannot exceed 20."),
    ratePerNight: z
      .number({ error: "Enter a nightly rate." })
      .min(1, "Rate must be at least ₱1."),
    sizeSqm: z
      .number({ error: "Enter a valid size." })
      .min(1, "Size must be at least 1 sqm.")
      .max(100_000, "Size is too large.")
      .optional(),
    amenities: z.array(z.string()).default([]),
    status: z.enum(["ready", "cleaning", "maintenance"]).default("ready"),
    readinessNote: z
      .string()
      .trim()
      .max(200, "Keep notes under 200 characters.")
      .optional()
      .default(""),
    useTtlock: z.boolean().default(false),
    ttlockLockId: z
      .number({ error: "Enter a valid TTLock lock ID." })
      .int("Lock ID must be a whole number.")
      .min(1, "Lock ID must be positive.")
      .optional(),
  })
  .superRefine((values, ctx) => {
    if (
      values.useTtlock &&
      (typeof values.ttlockLockId !== "number" ||
        !Number.isFinite(values.ttlockLockId))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["ttlockLockId"],
        message: "Enter a TTLock lock ID or turn off TTLock.",
      });
    }
  });

type RoomCreateInput = z.input<typeof roomCreateSchema>;
type RoomCreateValues = z.output<typeof roomCreateSchema>;

function emptyRoomValues(propertyId: string): RoomCreateInput {
  return {
    propertyId,
    name: "",
    type: "",
    floor: "",
    capacity: 2,
    ratePerNight: 2500,
    sizeSqm: undefined,
    amenities: ["Wi-Fi", "Air conditioning"],
    status: "ready",
    readinessNote: "Inspected and ready",
    useTtlock: false,
    ttlockLockId: undefined,
  };
}

async function resolveRoomTypeId(
  propertyId: string,
  values: RoomCreateValues,
  resolvedSizeSqm: number,
  roomTypes: RoomType[],
  upsertRoomType: (roomType: RoomType) => Promise<void>,
): Promise<string> {
  const label = values.type.trim();
  const existing = roomTypes.find(
    (item) =>
      item.propertyId === propertyId &&
      item.name.toLowerCase() === label.toLowerCase(),
  );
  if (existing) {
    return existing.id;
  }
  const roomType: RoomType = {
    id: crypto.randomUUID(),
    propertyId,
    name: label,
    description: `${label} units at this property.`,
    capacity: values.capacity,
    bedConfiguration: "Contact property for bed setup.",
    sizeSqm: resolvedSizeSqm,
    baseRate: values.ratePerNight,
    amenities: values.amenities,
    photos: [],
  };
  await upsertRoomType(roomType);
  return roomType.id;
}

export function RoomCreateDialog({
  open,
  onClose,
  defaultPropertyId,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  defaultPropertyId: string;
  onCreated?: () => void;
}) {
  const { data, upsertRoom, upsertRoomType } = useAppData();
  const { toast } = useToast();
  const [activeSection, setActiveSection] = useState<SectionId>("identity");
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<SectionId, HTMLElement | null>>({
    identity: null,
    pricing: null,
    housekeeping: null,
  });
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<RoomCreateInput, unknown, RoomCreateValues>({
    resolver: zodResolver(roomCreateSchema),
    mode: "onBlur",
    defaultValues: emptyRoomValues(defaultPropertyId),
  });

  useEffect(() => {
    if (open) {
      reset(emptyRoomValues(defaultPropertyId));
    }
  }, [open, defaultPropertyId, reset]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!open || !container) {
      return;
    }

    const orderedIds: SectionId[] = ["identity", "pricing", "housekeeping"];
    const updateActiveSection = () => {
      if (container.scrollTop <= 8) {
        setActiveSection("identity");
        return;
      }
      if (
        container.scrollTop + container.clientHeight >=
        container.scrollHeight - 8
      ) {
        setActiveSection("housekeeping");
        return;
      }
      const containerTop = container.getBoundingClientRect().top;
      let current: SectionId = "identity";
      for (const id of orderedIds) {
        const node = sectionRefs.current[id];
        if (!node) {
          continue;
        }
        if (node.getBoundingClientRect().top - containerTop <= 72) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    container.addEventListener("scroll", updateActiveSection, {
      passive: true,
    });
    return () => {
      container.removeEventListener("scroll", updateActiveSection);
    };
  }, [open]);

  const [
    rawPropertyId,
    rawName,
    rawType,
    rawCapacity,
    rawRatePerNight,
    rawStatus,
    rawUseTtlock,
  ] = useWatch({
    control,
    name: [
      "propertyId",
      "name",
      "type",
      "capacity",
      "ratePerNight",
      "status",
      "useTtlock",
    ],
  });

  const watchedPropertyId = rawPropertyId ?? "";
  const watchedName = rawName ?? "";
  const watchedType = rawType ?? "";
  const watchedCapacity = rawCapacity ?? 0;
  const watchedRate = rawRatePerNight ?? 0;
  const watchedStatus = rawStatus ?? "ready";
  const watchedUseTtlock = Boolean(rawUseTtlock);

  const identityMissingFields = [
    watchedPropertyId.trim().length < 1 ? "Property" : null,
    watchedName.trim().length < 2 ? "Room name" : null,
    watchedType.trim().length < 2 ? "category" : null,
    !Number.isFinite(watchedCapacity) ||
    watchedCapacity < 1 ||
    watchedCapacity > 20
      ? "capacity"
      : null,
  ].filter((item): item is string => item !== null);
  const identityMissingCount = identityMissingFields.length;
  const identityComplete = identityMissingCount === 0;
  const identityStatusLabel =
    identityMissingFields.length === 0
      ? null
      : identityMissingFields.length === 1
        ? `${identityMissingFields[0].charAt(0).toUpperCase()}${identityMissingFields[0].slice(1)} required`
        : identityMissingFields.length === 2
          ? `${identityMissingFields[0].charAt(0).toUpperCase()}${identityMissingFields[0].slice(1)} & ${identityMissingFields[1]} required`
          : `${identityMissingFields[0].charAt(0).toUpperCase()}${identityMissingFields[0].slice(1)}, ${identityMissingFields[1]} & ${identityMissingFields.length - 2} more required`;
  const pricingComplete = Number.isFinite(watchedRate) && watchedRate >= 1;
  const statusMeta =
    watchedStatus === "cleaning"
      ? "Cleaning"
      : watchedStatus === "maintenance"
        ? "Out of service"
        : "Ready";

  const scrollToSection = (sectionId: SectionId) => {
    setActiveSection(sectionId);
    sectionRefs.current[sectionId]?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const navItems: {
    id: SectionId;
    label: string;
    mobileLabel: string;
    meta: string;
    complete?: boolean;
  }[] = [
    {
      id: "identity",
      label: "Unit identity",
      mobileLabel: "Identity",
      meta: identityComplete ? "Done" : `${identityMissingCount} req`,
      complete: identityComplete,
    },
    {
      id: "pricing",
      label: "Pricing & specs",
      mobileLabel: "Pricing",
      meta: pricingComplete ? "Done" : "1 req",
      complete: pricingComplete,
    },
    {
      id: "housekeeping",
      label: "Housekeeping",
      mobileLabel: "Housekeeping",
      meta: statusMeta,
    },
  ];

  const hasProperties = data.properties.length > 0;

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
      const resolvedSizeSqm =
        typeof values.sizeSqm === "number" && Number.isFinite(values.sizeSqm)
          ? values.sizeSqm
          : 0;
      const roomTypeId = await resolveRoomTypeId(
        values.propertyId,
        values,
        resolvedSizeSqm,
        data.roomTypes,
        upsertRoomType,
      );
      const room: Room = {
        id: crypto.randomUUID(),
        propertyId: values.propertyId,
        roomTypeId,
        name: values.name.trim(),
        type: values.type.trim(),
        floor: values.floor.trim(),
        capacity: values.capacity,
        ratePerNight: values.ratePerNight,
        sizeSqm: resolvedSizeSqm,
        status: values.status,
        amenities: values.amenities,
        readinessNote: values.readinessNote.trim(),
        lastInspectedAt: new Date().toISOString(),
        ttlockLockId: values.useTtlock ? (values.ttlockLockId ?? null) : null,
      };
      await upsertRoom(room);
      toast.success("Room added", {
        description: `${room.name} is listed and ready for bookings.`,
      });
      onCreated?.();
      onClose();
    } catch (error) {
      toast.error("Could not add room", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        title="Add room"
        titleClassName="font-heading text-xl font-normal"
        headerMeta={
          <span className="text-[11px] text-muted">
            Required fields marked with <span className="text-danger">*</span>
          </span>
        }
        description="Assign a physical unit to a property. A matching room category is created when needed for the public booking site."
        size="xl"
        bodyClassName="flex flex-col overflow-hidden p-0 md:flex-row"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={requestClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="room-create-form"
              variant="primary"
              size="sm"
              loading={isSubmitting}
              disabled={!hasProperties}
            >
              {isSubmitting ? "Saving…" : "Create room"}
              {!isSubmitting ? <Plus className="size-3.5" aria-hidden /> : null}
            </Button>
          </>
        }
      >
        {!hasProperties ? (
          <p className="px-5 py-6 text-sm text-muted sm:px-6">
            Add a property first, then you can attach rooms to it.
          </p>
        ) : (
          <>
            <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-canvas/50 px-4 py-2 md:hidden">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-current={activeSection === item.id ? "step" : undefined}
                  onClick={() => scrollToSection(item.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-control px-2.5 py-1 text-xs font-medium transition-colors",
                    activeSection === item.id
                      ? "bg-primary/10 text-primary"
                      : "text-muted hover:text-ink",
                  )}
                >
                  {item.complete ? (
                    <CheckCircle2 className="size-3 text-success" aria-hidden />
                  ) : null}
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
                          "inline-flex shrink-0 items-center gap-1 font-mono text-[10px]",
                          item.complete
                            ? "text-success"
                            : active
                              ? "text-primary"
                              : "text-muted",
                        )}
                      >
                        {item.complete ? (
                          <CheckCircle2
                            className="size-3 shrink-0"
                            aria-hidden
                          />
                        ) : null}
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
                id="room-create-form"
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
                      Unit identity
                    </h3>
                    {identityStatusLabel ? (
                      <span className="text-[11px] font-medium text-warning">
                        {identityStatusLabel}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                        <CheckCircle2 className="size-3.5" aria-hidden />
                        Essentials complete
                      </span>
                    )}
                  </div>

                  <Field
                    label="Property"
                    htmlFor="create-room-property"
                    required
                    error={errors.propertyId?.message}
                  >
                    <Select
                      id="create-room-property"
                      invalid={Boolean(errors.propertyId)}
                      {...register("propertyId")}
                    >
                      {data.properties.map((property) => (
                        <option key={property.id} value={property.id}>
                          {property.name}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Room name"
                      htmlFor="create-room-name"
                      required
                      error={errors.name?.message}
                    >
                      <Input
                        id="create-room-name"
                        placeholder="Loft 109"
                        invalid={Boolean(errors.name)}
                        {...register("name")}
                      />
                    </Field>
                    <Field
                      label="Room category"
                      htmlFor="create-room-type"
                      required
                      error={errors.type?.message}
                      hint="Matches an existing category or creates one"
                    >
                      <Input
                        id="create-room-type"
                        placeholder="Heritage Loft"
                        invalid={Boolean(errors.type)}
                        {...register("type")}
                      />
                    </Field>
                    <Field
                      label="Floor / location"
                      htmlFor="create-room-floor"
                      hint="Optional"
                      error={errors.floor?.message}
                    >
                      <Input
                        id="create-room-floor"
                        placeholder="1F"
                        invalid={Boolean(errors.floor)}
                        {...register("floor")}
                      />
                    </Field>
                    <Field
                      label="Capacity"
                      htmlFor="create-room-capacity"
                      required
                      error={errors.capacity?.message}
                    >
                      <div className="relative">
                        <Input
                          id="create-room-capacity"
                          type="number"
                          min={1}
                          max={20}
                          className="pr-16 tabular-nums"
                          invalid={Boolean(errors.capacity)}
                          {...register("capacity", { valueAsNumber: true })}
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">
                          guests
                        </span>
                      </div>
                    </Field>
                  </div>
                </section>

                <section
                  ref={(node) => {
                    sectionRefs.current.pricing = node;
                  }}
                  data-section-id="pricing"
                  className="space-y-4 px-5 py-5 sm:px-6"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                      Pricing &amp; specs
                    </h3>
                    {pricingComplete ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                        <CheckCircle2 className="size-3.5" aria-hidden />
                        Essentials complete
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-warning">
                        Nightly rate required
                      </span>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Nightly rate"
                      htmlFor="create-room-rate"
                      required
                      error={errors.ratePerNight?.message}
                    >
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted">
                          ₱
                        </span>
                        <Input
                          id="create-room-rate"
                          type="number"
                          min={1}
                          className="pl-7 tabular-nums"
                          invalid={Boolean(errors.ratePerNight)}
                          {...register("ratePerNight", { valueAsNumber: true })}
                        />
                      </div>
                    </Field>
                    <Field
                      label="Size"
                      htmlFor="create-room-size"
                      hint="Optional"
                      error={errors.sizeSqm?.message}
                    >
                      <div className="relative">
                        <Input
                          id="create-room-size"
                          type="number"
                          min={1}
                          placeholder="34"
                          className="pr-12 tabular-nums"
                          invalid={Boolean(errors.sizeSqm)}
                          {...register("sizeSqm", {
                            setValueAs: (value: unknown) =>
                              value === "" ||
                              value === null ||
                              value === undefined
                                ? undefined
                                : Number(value),
                          })}
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">
                          sqm
                        </span>
                      </div>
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
                          options={ROOM_AMENITY_OPTIONS}
                          selected={field.value ?? []}
                          onChange={field.onChange}
                        />
                      )}
                    />
                  </Field>
                </section>

                <section
                  ref={(node) => {
                    sectionRefs.current.housekeeping = node;
                  }}
                  data-section-id="housekeeping"
                  className="space-y-4 px-5 py-5 sm:px-6"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                      Housekeeping
                    </h3>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                      <CheckCircle2 className="size-3.5" aria-hidden />
                      Complete
                    </span>
                  </div>

                  <Field label="Initial status" error={errors.status?.message}>
                    <Controller
                      control={control}
                      name="status"
                      render={({ field }) => (
                        <fieldset
                          aria-label="Initial status"
                          className="m-0 grid grid-cols-3 divide-x divide-line overflow-hidden rounded-control border border-line bg-surface p-0"
                        >
                          {INITIAL_STATUS_OPTIONS.map((option) => {
                            const active = field.value === option.value;
                            return (
                              <label
                                key={option.value}
                                className={cn(
                                  "flex cursor-pointer items-center justify-center gap-1.5 px-3 py-2 text-xs transition-colors focus-within:ring-2 focus-within:ring-inset focus-within:ring-secondary/45",
                                  active
                                    ? "bg-primary/8 font-medium text-primary"
                                    : "text-muted hover:bg-canvas hover:text-ink",
                                )}
                              >
                                <input
                                  type="radio"
                                  name={field.name}
                                  value={option.value}
                                  checked={active}
                                  onChange={() => field.onChange(option.value)}
                                  className="sr-only"
                                />
                                {active ? (
                                  <Check
                                    className="size-3.5 shrink-0"
                                    aria-hidden
                                  />
                                ) : null}
                                <span>{option.label}</span>
                              </label>
                            );
                          })}
                        </fieldset>
                      )}
                    />
                  </Field>

                  <Field
                    label="Readiness note"
                    htmlFor="create-room-note"
                    hint="Optional"
                    error={errors.readinessNote?.message}
                  >
                    <Textarea
                      id="create-room-note"
                      className="min-h-20"
                      placeholder="Inspected and ready"
                      invalid={Boolean(errors.readinessNote)}
                      {...register("readinessNote")}
                    />
                  </Field>

                  <div className="space-y-3 rounded-control border border-line bg-canvas/50 p-3.5">
                    <Controller
                      control={control}
                      name="useTtlock"
                      render={({ field }) => (
                        <Switch
                          label="Use TTLock smart lock (optional)"
                          description="Leave off to use manual access instructions (such as keybox or front desk) for this unit."
                          checked={Boolean(field.value)}
                          onChange={(event) => {
                            const nextChecked = event.target.checked;
                            field.onChange(nextChecked);
                            if (!nextChecked) {
                              setValue("ttlockLockId", undefined, {
                                shouldDirty: true,
                              });
                              clearErrors("ttlockLockId");
                            }
                          }}
                        />
                      )}
                    />
                    {watchedUseTtlock ? (
                      <Field
                        label="TTLock lock ID"
                        htmlFor="create-room-ttlock-lock-id"
                        required
                        hint="Provisions a booking-hour passcode via TTLock gateway"
                        error={errors.ttlockLockId?.message}
                      >
                        <Input
                          id="create-room-ttlock-lock-id"
                          type="number"
                          min={1}
                          placeholder="e.g. 555111"
                          className="tabular-nums"
                          invalid={Boolean(errors.ttlockLockId)}
                          {...register("ttlockLockId", {
                            setValueAs: (value: unknown) =>
                              value === "" ||
                              value === null ||
                              value === undefined
                                ? undefined
                                : Number(value),
                          })}
                        />
                      </Field>
                    ) : null}
                  </div>
                </section>
              </form>
            </div>
          </>
        )}
      </Dialog>

      <ConfirmationDialog
        open={open && confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          reset(emptyRoomValues(defaultPropertyId));
          onClose();
        }}
        title="Discard unsaved room?"
        description="You have started adding this room unit. Closing now will discard your changes."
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
