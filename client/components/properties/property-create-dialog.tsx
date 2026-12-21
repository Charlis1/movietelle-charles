"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/form-controls";
import { Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { slugifyName, uniqueSlug } from "@/lib/slug";
import type { Property } from "@/types/domain";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const propertyCreateSchema = z.object({
  name: z.string().trim().min(2, "Enter a property name."),
  city: z.string().trim().min(2, "Enter a city."),
  province: z.string().trim().min(2, "Enter a province or region."),
  address: z.string().trim().min(4, "Enter the street address."),
  description: z
    .string()
    .trim()
    .min(12, "Add a short description guests will see."),
  accent: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Use a hex color like #2563eb."),
  amenities: z.string().trim().min(2, "List at least one amenity."),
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

type PropertyCreateValues = z.infer<typeof propertyCreateSchema>;

const defaultValues: PropertyCreateValues = {
  name: "",
  city: "",
  province: "",
  address: "",
  description: "",
  accent: "#2563eb",
  amenities: "Wi-Fi, Air conditioning",
  managerName: "",
  managerPhone: "",
  checkInTime: "15:00",
  checkOutTime: "11:00",
  houseRules: "Quiet hours after 10:00 PM.",
  requireRegistrationSubmitted: true,
  requireIdentityReviewed: true,
  requirePaymentCleared: true,
  hoursBeforeArrival: 24,
};

export function PropertyCreateDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { data, upsertProperty } = useAppData();
  const { toast } = useToast();
  const router = useRouter();
  const deskHref = useHostDeskHref();
  const usedSlugs = useMemo(
    () => new Set(data.properties.map((property) => property.slug)),
    [data.properties],
  );
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PropertyCreateValues>({
    resolver: zodResolver(propertyCreateSchema),
    mode: "onBlur",
    defaultValues,
  });

  useEffect(() => {
    if (open) {
      reset(defaultValues);
    }
  }, [open, reset]);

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
        accent: values.accent,
        photos: [],
        amenities: values.amenities
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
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

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add property"
      description="Create a new listing for your portfolio. You can refine access steps and photos later."
      size="lg"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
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
      <form
        id="property-create-form"
        onSubmit={onSubmit}
        noValidate
        className="space-y-5"
      >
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
              invalid={Boolean(errors.city)}
              {...register("city")}
            />
          </Field>
          <Field
            label="Province / region"
            htmlFor="create-property-province"
            required
            error={errors.province?.message}
          >
            <Input
              id="create-property-province"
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
              invalid={Boolean(errors.address)}
              {...register("address")}
            />
          </Field>
          <Field
            label="Brand color"
            htmlFor="create-property-accent"
            required
            error={errors.accent?.message}
            hint="Hex color for public pages"
          >
            <Input
              id="create-property-accent"
              type="color"
              className="h-10 w-full cursor-pointer p-1"
              invalid={Boolean(errors.accent)}
              {...register("accent")}
            />
          </Field>
          <Field
            label="Amenities"
            htmlFor="create-property-amenities"
            required
            error={errors.amenities?.message}
            hint="Comma-separated"
          >
            <Input
              id="create-property-amenities"
              invalid={Boolean(errors.amenities)}
              {...register("amenities")}
            />
          </Field>
        </div>

        <Field
          label="Description"
          htmlFor="create-property-description"
          required
          error={errors.description?.message}
        >
          <Textarea
            id="create-property-description"
            className="min-h-24"
            invalid={Boolean(errors.description)}
            {...register("description")}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Manager name"
            htmlFor="create-property-manager"
            required
            error={errors.managerName?.message}
          >
            <Input
              id="create-property-manager"
              invalid={Boolean(errors.managerName)}
              {...register("managerName")}
            />
          </Field>
          <Field
            label="Manager phone"
            htmlFor="create-property-phone"
            required
            error={errors.managerPhone?.message}
          >
            <Input
              id="create-property-phone"
              type="tel"
              invalid={Boolean(errors.managerPhone)}
              {...register("managerPhone")}
            />
          </Field>
          <Field
            label="Check-in time"
            htmlFor="create-property-checkin"
            required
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
            required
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
          required
          error={errors.houseRules?.message}
          hint="One rule per line"
        >
          <Textarea
            id="create-property-rules"
            className="min-h-24"
            invalid={Boolean(errors.houseRules)}
            {...register("houseRules")}
          />
        </Field>

        <section className="rounded-card border border-line bg-canvas/40 p-4">
          <h3 className="text-xs font-semibold text-ink">
            Manual access release conditions
          </h3>
          <div className="mt-4 space-y-4">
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
