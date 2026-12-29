"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { RoomType } from "@/controllers/domain-types";
import { userFacingError } from "@/lib/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const roomTypeSchema = z.object({
  propertyId: z.string().min(1, "Select a property."),
  name: z
    .string()
    .trim()
    .min(2, "Enter a category name.")
    .max(120, "Keep the name under 120 characters."),
  description: z
    .string()
    .trim()
    .max(1000, "Keep the description under 1000 characters.")
    .optional()
    .default(""),
  bedConfiguration: z
    .string()
    .trim()
    .max(160, "Keep bed details under 160 characters.")
    .optional()
    .default(""),
  capacity: z
    .number({ error: "Enter guest capacity." })
    .int("Use whole guests.")
    .min(1, "Capacity must be at least 1.")
    .max(20, "Capacity cannot exceed 20."),
  baseRate: z
    .number({ error: "Enter a nightly rate." })
    .min(1, "Nightly rate must be at least ₱1."),
  sizeSqm: z
    .number({ error: "Enter a valid size." })
    .min(1, "Size must be at least 1 sqm.")
    .max(100_000, "Size is too large.")
    .optional(),
  amenities: z.string().trim().optional().default(""),
  photos: z.string().trim().optional().default(""),
});

type FormInput = z.input<typeof roomTypeSchema>;
type FormValues = z.output<typeof roomTypeSchema>;

export function RoomTypeDialog({
  roomType,
  defaultPropertyId,
  onClose,
}: {
  roomType: RoomType | null;
  defaultPropertyId: string;
  onClose: () => void;
}) {
  const { data, upsertRoomType, deleteRoomType } = useAppData();
  const { toast } = useToast();
  const isEditing = Boolean(roomType);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const assignedRoomCount = roomType
    ? data.rooms.filter((room) => room.roomTypeId === roomType.id).length
    : 0;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(roomTypeSchema),
    mode: "onBlur",
    defaultValues: roomType
      ? {
          propertyId: roomType.propertyId,
          name: roomType.name,
          description: roomType.description,
          bedConfiguration: roomType.bedConfiguration,
          capacity: roomType.capacity,
          baseRate: roomType.baseRate,
          sizeSqm: roomType.sizeSqm > 0 ? roomType.sizeSqm : undefined,
          amenities: roomType.amenities.join(", "),
          photos: roomType.photos.join("\n"),
        }
      : {
          propertyId: defaultPropertyId,
          name: "",
          description: "",
          bedConfiguration: "1 Queen bed",
          capacity: 2,
          baseRate: 3500,
          sizeSqm: undefined,
          amenities: "",
          photos: "",
        },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const amenities = values.amenities
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      const photos = values.photos
        .split("\n")
        .map((item) => item.trim())
        .filter(Boolean);
      const resolvedSizeSqm =
        typeof values.sizeSqm === "number" && Number.isFinite(values.sizeSqm)
          ? values.sizeSqm
          : 0;

      await upsertRoomType({
        id: roomType?.id ?? crypto.randomUUID(),
        propertyId: roomType?.propertyId ?? values.propertyId,
        name: values.name,
        description: values.description,
        bedConfiguration:
          values.bedConfiguration || "Contact property for bed setup.",
        capacity: values.capacity,
        baseRate: values.baseRate,
        sizeSqm: resolvedSizeSqm,
        amenities,
        photos,
      });

      toast.success(isEditing ? "Category updated" : "Category created", {
        description: `${values.name} is saved to the catalog.`,
      });
      onClose();
    } catch (error) {
      toast.error("Could not save room category", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  const handleDelete = async () => {
    if (!roomType) {
      return;
    }
    setDeleting(true);
    try {
      await deleteRoomType(roomType.id);
      toast.success("Category deleted", {
        description: `${roomType.name} was removed.`,
      });
      setConfirmDeleteOpen(false);
      onClose();
    } catch (error) {
      toast.error("Could not delete category", {
        description: userFacingError(error, "Try again shortly."),
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Dialog
        open
        onClose={() => {
          if (!isSubmitting && !deleting) {
            onClose();
          }
        }}
        title={isEditing ? `Edit ${roomType?.name}` : "Add room category"}
        titleClassName="font-heading text-xl font-normal"
        description={
          isEditing
            ? `Storefront pricing, bed details, and photos for this category (${assignedRoomCount} ${assignedRoomCount === 1 ? "room" : "rooms"} assigned).`
            : "Define a storefront room category with pricing, capacity, bed setup, and photos."
        }
        size="lg"
        bodyClassName="overflow-y-auto p-0"
        footerClassName={isEditing ? "justify-between" : undefined}
        footer={
          <>
            {isEditing ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:bg-danger/8 hover:text-danger"
                disabled={isSubmitting || deleting}
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 className="size-3.5" aria-hidden />
                Delete
              </Button>
            ) : null}
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={isSubmitting || deleting}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="room-type-form"
                variant="primary"
                size="sm"
                loading={isSubmitting}
                disabled={isEditing && !isDirty}
              >
                {isSubmitting
                  ? "Saving…"
                  : isEditing
                    ? "Save category"
                    : "Create category"}
              </Button>
            </div>
          </>
        }
      >
        <form
          id="room-type-form"
          onSubmit={onSubmit}
          noValidate
          className="divide-y divide-line"
        >
          <section className="space-y-4 px-5 py-5 sm:px-6">
            <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Category details
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Property"
                htmlFor="rt-property"
                required
                error={errors.propertyId?.message}
              >
                <Select
                  id="rt-property"
                  disabled={isEditing}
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
              <Field
                label="Category name"
                htmlFor="rt-name"
                required
                error={errors.name?.message}
              >
                <Input
                  id="rt-name"
                  placeholder="Deluxe King Suite"
                  invalid={Boolean(errors.name)}
                  {...register("name")}
                />
              </Field>
              <Field
                label="Bed configuration"
                htmlFor="rt-beds"
                hint="Shown on storefront cards"
                error={errors.bedConfiguration?.message}
              >
                <Input
                  id="rt-beds"
                  placeholder="1 King bed · Sofa bed"
                  invalid={Boolean(errors.bedConfiguration)}
                  {...register("bedConfiguration")}
                />
              </Field>
              <Field
                label="Capacity"
                htmlFor="rt-capacity"
                required
                error={errors.capacity?.message}
              >
                <div className="relative">
                  <Input
                    id="rt-capacity"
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
              <Field
                label="Description"
                htmlFor="rt-description"
                hint="Optional · shown on public booking pages"
                error={errors.description?.message}
                className="sm:col-span-2"
              >
                <Textarea
                  id="rt-description"
                  rows={2}
                  placeholder="Corner suite with skyline views, workspace, and private balcony."
                  invalid={Boolean(errors.description)}
                  {...register("description")}
                />
              </Field>
            </div>
          </section>

          <section className="space-y-4 px-5 py-5 sm:px-6">
            <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Pricing, specs &amp; media
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Base nightly rate"
                htmlFor="rt-rate"
                required
                error={errors.baseRate?.message}
              >
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted">
                    ₱
                  </span>
                  <Input
                    id="rt-rate"
                    type="number"
                    min={1}
                    className="pl-7 tabular-nums"
                    invalid={Boolean(errors.baseRate)}
                    {...register("baseRate", { valueAsNumber: true })}
                  />
                </div>
              </Field>
              <Field
                label="Size"
                htmlFor="rt-size"
                hint="Optional"
                error={errors.sizeSqm?.message}
              >
                <div className="relative">
                  <Input
                    id="rt-size"
                    type="number"
                    min={1}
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
              <Field
                label="Amenities"
                htmlFor="rt-amenities"
                hint="Optional · comma-separated"
                error={errors.amenities?.message}
                className="sm:col-span-2"
              >
                <Input
                  id="rt-amenities"
                  placeholder="Wi-Fi, Air conditioning, Smart TV, Espresso bar"
                  invalid={Boolean(errors.amenities)}
                  {...register("amenities")}
                />
              </Field>
              <Field
                label="Photo URLs"
                htmlFor="rt-photos"
                hint="Optional · one image URL or /images/... path per line"
                error={errors.photos?.message}
                className="sm:col-span-2"
              >
                <Textarea
                  id="rt-photos"
                  rows={2}
                  placeholder="/images/stay-minimal-suite.png"
                  invalid={Boolean(errors.photos)}
                  {...register("photos")}
                />
              </Field>
            </div>
          </section>
        </form>
      </Dialog>

      <ConfirmationDialog
        open={confirmDeleteOpen}
        onClose={() => {
          if (!deleting) {
            setConfirmDeleteOpen(false);
          }
        }}
        onConfirm={() => void handleDelete()}
        title={`Delete ${roomType?.name ?? "category"}?`}
        description="Categories with rooms assigned cannot be deleted until those rooms are reassigned or deleted."
        confirmLabel={deleting ? "Deleting…" : "Delete category"}
        cancelLabel="Cancel"
        tone="danger"
        loading={deleting}
      />
    </>
  );
}
