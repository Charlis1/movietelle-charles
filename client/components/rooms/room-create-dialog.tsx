"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { AmenityChipGroup } from "@/components/ui/amenity-chip-group";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import { cn } from "@/lib/cn";
import type { Room, RoomStatus, RoomType } from "@/controllers/domain-types";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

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

const roomCreateSchema = z.object({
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
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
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
        size="lg"
        bodyClassName="overflow-y-auto p-0"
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
          <form
            id="room-create-form"
            onSubmit={onSubmit}
            noValidate
            className="divide-y divide-line"
          >
            <section className="space-y-4 px-5 py-5 sm:px-6">
              <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                Unit identity
              </h3>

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

            <section className="space-y-4 px-5 py-5 sm:px-6">
              <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                Pricing &amp; specs
              </h3>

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
                          value === "" || value === null || value === undefined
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

            <section className="space-y-4 px-5 py-5 sm:px-6">
              <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
                Housekeeping
              </h3>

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
            </section>
          </form>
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
