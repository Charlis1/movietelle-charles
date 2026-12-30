"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const taskCreateSchema = z.object({
  roomId: z.string().min(1, "Select a room."),
  title: z
    .string()
    .trim()
    .min(2, "Enter a task description.")
    .max(160, "Keep the title under 160 characters."),
  type: z.enum(["housekeeping", "maintenance", "assistance"]),
  assignee: z
    .string()
    .trim()
    .min(2, "Enter who this task is assigned to.")
    .max(100, "Keep the assignee under 100 characters."),
  dueDate: z.string().optional().default(""),
});

type FormInput = z.input<typeof taskCreateSchema>;
type FormValues = z.output<typeof taskCreateSchema>;

export function TaskCreateDialog({
  open,
  defaultPropertyId,
  onClose,
}: {
  open: boolean;
  defaultPropertyId: string;
  onClose: () => void;
}) {
  const { data, createTask } = useAppData();
  const today = useToday();
  const { toast } = useToast();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const scopedRooms = useMemo(
    () =>
      data.rooms.filter(
        (room) =>
          !room.archived &&
          (defaultPropertyId === "all" ||
            room.propertyId === defaultPropertyId),
      ),
    [data.rooms, defaultPropertyId],
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(taskCreateSchema),
    mode: "onBlur",
    defaultValues: {
      roomId: scopedRooms[0]?.id ?? "",
      title: "",
      type: "housekeeping",
      assignee: "",
      dueDate: today || "",
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await createTask({
        roomId: values.roomId,
        title: values.title,
        type: values.type,
        assignee: values.assignee,
        dueAt: values.dueDate ? `${values.dueDate}T12:00:00.000Z` : undefined,
      });
      toast.success("Task assigned", {
        description: `"${values.title}" assigned to ${values.assignee}.`,
      });
      onClose();
    } catch (error) {
      setSubmitError(userFacingError(error, "Unable to create staff task."));
    }
  });

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!isSubmitting) {
          onClose();
        }
      }}
      title="New staff task"
      titleClassName="font-heading text-xl font-normal"
      description="Assign a housekeeping, maintenance, or guest-assistance task to a room."
      size="md"
      bodyClassName="overflow-y-auto p-5 sm:p-6"
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-task-form"
            variant="primary"
            size="sm"
            loading={isSubmitting}
            disabled={!scopedRooms.length}
          >
            {isSubmitting ? "Creating…" : "Create task"}
          </Button>
        </>
      }
    >
      <form
        id="create-task-form"
        onSubmit={onSubmit}
        noValidate
        className="space-y-4"
      >
        <Field
          label="Room"
          htmlFor="ct-room"
          required
          error={errors.roomId?.message}
        >
          <Select
            id="ct-room"
            invalid={Boolean(errors.roomId)}
            {...register("roomId")}
          >
            {scopedRooms.length === 0 ? (
              <option value="">No active rooms available</option>
            ) : (
              scopedRooms.map((room) => {
                const property = data.properties.find(
                  (item) => item.id === room.propertyId,
                );
                return (
                  <option key={room.id} value={room.id}>
                    {room.name}
                    {property ? ` · ${property.name}` : ""}
                  </option>
                );
              })
            )}
          </Select>
        </Field>

        <Field
          label="Task"
          htmlFor="ct-title"
          required
          error={errors.title?.message}
        >
          <Input
            id="ct-title"
            placeholder="Turnover clean, replace AC filter, deliver extra towels…"
            invalid={Boolean(errors.title)}
            {...register("title")}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="ct-type" required>
            <Select id="ct-type" {...register("type")}>
              <option value="housekeeping">Housekeeping</option>
              <option value="maintenance">Maintenance</option>
              <option value="assistance">Guest assistance</option>
            </Select>
          </Field>
          <Field
            label="Due date"
            htmlFor="ct-due"
            hint="Optional"
            error={errors.dueDate?.message}
          >
            <Input id="ct-due" type="date" {...register("dueDate")} />
          </Field>
        </div>

        <Field
          label="Assigned to"
          htmlFor="ct-assignee"
          required
          error={errors.assignee?.message}
        >
          <Input
            id="ct-assignee"
            placeholder="Housekeeping team, Alex Reyes…"
            invalid={Boolean(errors.assignee)}
            {...register("assignee")}
          />
        </Field>

        {submitError ? (
          <p role="alert" className="text-xs leading-5 text-danger">
            {submitError}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
