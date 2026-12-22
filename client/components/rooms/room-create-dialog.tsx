"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import type { Room, RoomType } from "@/types/domain";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const roomCreateSchema = z.object({
  propertyId: z.string().trim().min(1, "Choose a property."),
  name: z.string().trim().min(2, "Enter a room name."),
  type: z.string().trim().min(2, "Enter a room category."),
  floor: z.string().trim().min(1, "Enter a floor or location."),
  capacity: z
    .number({ error: "Enter a number of guests." })
    .int("Use whole guests.")
    .min(1, "Capacity must be at least one.")
    .max(20, "Capacity cannot exceed 20."),
  ratePerNight: z
    .number({ error: "Enter a nightly rate." })
    .min(1, "Rate must be at least ₱1."),
  sizeSqm: z
    .number({ error: "Enter the room size." })
    .min(1, "Size must be at least 1 sqm."),
  amenities: z.string().trim().min(2, "List at least one amenity."),
  readinessNote: z.string().trim().max(200, "Keep notes under 200 characters."),
});

type RoomCreateValues = z.infer<typeof roomCreateSchema>;

function emptyRoomValues(propertyId: string): RoomCreateValues {
  return {
    propertyId,
    name: "",
    type: "",
    floor: "",
    capacity: 2,
    ratePerNight: 2500,
    sizeSqm: 24,
    amenities: "Wi-Fi, Air conditioning",
    readinessNote: "Ready for guest arrival.",
  };
}

async function resolveRoomTypeId(
  propertyId: string,
  values: RoomCreateValues,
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
  const amenities = values.amenities
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const roomType: RoomType = {
    id: crypto.randomUUID(),
    propertyId,
    name: label,
    description: `${label} units at this property.`,
    capacity: values.capacity,
    bedConfiguration: "Contact property for bed setup.",
    sizeSqm: values.sizeSqm,
    baseRate: values.ratePerNight,
    amenities,
    photos: [],
  };
  await upsertRoomType(roomType);
  return roomType.id;
}

export function RoomCreateDialog({
  open,
  onClose,
  defaultPropertyId,
}: {
  open: boolean;
  onClose: () => void;
  defaultPropertyId: string;
}) {
  const { data, upsertRoom, upsertRoomType } = useAppData();
  const { toast } = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RoomCreateValues>({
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

  const onSubmit = handleSubmit(async (values) => {
    try {
      const roomTypeId = await resolveRoomTypeId(
        values.propertyId,
        values,
        data.roomTypes,
        upsertRoomType,
      );
      const amenities = values.amenities
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      const room: Room = {
        id: crypto.randomUUID(),
        propertyId: values.propertyId,
        roomTypeId,
        name: values.name.trim(),
        type: values.type.trim(),
        floor: values.floor.trim(),
        capacity: values.capacity,
        ratePerNight: values.ratePerNight,
        sizeSqm: values.sizeSqm,
        status: "ready",
        amenities,
        readinessNote: values.readinessNote.trim(),
        lastInspectedAt: new Date().toISOString(),
      };
      await upsertRoom(room);
      toast.success("Room added", {
        description: `${room.name} is listed and ready for bookings.`,
      });
      onClose();
    } catch (error) {
      toast.error("Could not add room", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add room"
      description="Assign a physical unit to a property. A matching room category is created when needed for the public booking site."
      size="lg"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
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
        <p className="text-sm text-muted">
          Add a property first, then you can attach rooms to it.
        </p>
      ) : (
        <form
          id="room-create-form"
          onSubmit={onSubmit}
          noValidate
          className="space-y-5"
        >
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
                placeholder="Room 201"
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
                placeholder="Deluxe double"
                invalid={Boolean(errors.type)}
                {...register("type")}
              />
            </Field>
            <Field
              label="Floor / location"
              htmlFor="create-room-floor"
              required
              error={errors.floor?.message}
            >
              <Input
                id="create-room-floor"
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
              <Input
                id="create-room-capacity"
                type="number"
                min={1}
                max={20}
                invalid={Boolean(errors.capacity)}
                {...register("capacity", { valueAsNumber: true })}
              />
            </Field>
            <Field
              label="Nightly rate"
              htmlFor="create-room-rate"
              required
              error={errors.ratePerNight?.message}
            >
              <Input
                id="create-room-rate"
                type="number"
                min={1}
                invalid={Boolean(errors.ratePerNight)}
                {...register("ratePerNight", { valueAsNumber: true })}
              />
            </Field>
            <Field
              label="Size (sqm)"
              htmlFor="create-room-size"
              required
              error={errors.sizeSqm?.message}
            >
              <Input
                id="create-room-size"
                type="number"
                min={1}
                invalid={Boolean(errors.sizeSqm)}
                {...register("sizeSqm", { valueAsNumber: true })}
              />
            </Field>
          </div>

          <Field
            label="Amenities"
            htmlFor="create-room-amenities"
            required
            error={errors.amenities?.message}
            hint="Comma-separated"
          >
            <Input
              id="create-room-amenities"
              invalid={Boolean(errors.amenities)}
              {...register("amenities")}
            />
          </Field>

          <Field
            label="Readiness note"
            htmlFor="create-room-note"
            error={errors.readinessNote?.message}
          >
            <Textarea
              id="create-room-note"
              className="min-h-20"
              invalid={Boolean(errors.readinessNote)}
              {...register("readinessNote")}
            />
          </Field>
        </form>
      )}
    </Dialog>
  );
}
