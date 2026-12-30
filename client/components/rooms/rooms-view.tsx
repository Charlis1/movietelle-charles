"use client";

import { FilterToolbar } from "@/components/admin/filter-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { RoomBlocksDialog } from "@/components/rooms/room-blocks-dialog";
import { RoomCreateDialog } from "@/components/rooms/room-create-dialog";
import { RoomTypeDialog } from "@/components/rooms/room-type-dialog";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { DropdownMenu } from "@/components/ui/dropdown";
import { DataEmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/form-controls";
import { Input, SearchInput, Select, Textarea } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { TableRowsSkeleton } from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { usePagination } from "@/hooks/use-pagination";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import type { Room, RoomStatus, RoomType } from "@/controllers/domain-types";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Archive,
  ArchiveRestore,
  BedDouble,
  CircleCheck,
  Hammer,
  Layers,
  Paintbrush,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

const roomSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a room name."),
    type: z.string().trim().min(2, "Enter a room type."),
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
    status: z.enum(["ready", "occupied", "cleaning", "maintenance", "blocked"]),
    readinessNote: z
      .string()
      .trim()
      .max(200, "Keep notes under 200 characters."),
    amenities: z.string().trim().optional().default(""),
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

type RoomFormInput = z.input<typeof roomSchema>;
type RoomFormValues = z.output<typeof roomSchema>;

function valuesFromRoom(room: Room): RoomFormInput {
  const hasTtlock =
    typeof room.ttlockLockId === "number" && room.ttlockLockId > 0;
  return {
    name: room.name,
    type: room.type,
    floor: room.floor,
    capacity: room.capacity,
    ratePerNight: room.ratePerNight,
    sizeSqm: room.sizeSqm > 0 ? room.sizeSqm : undefined,
    status: room.status,
    readinessNote: room.readinessNote,
    amenities: room.amenities.join(", "),
    useTtlock: hasTtlock,
    ttlockLockId: hasTtlock ? (room.ttlockLockId ?? undefined) : undefined,
  };
}

function RoomEditDialog({
  room,
  propertyName,
  onClose,
}: {
  room: Room;
  propertyName: string;
  onClose: () => void;
}) {
  const { data, upsertRoom, upsertRoomType, deleteRoom } = useAppData();
  const { toast } = useToast();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<RoomFormInput, unknown, RoomFormValues>({
    resolver: zodResolver(roomSchema),
    mode: "onBlur",
    defaultValues: valuesFromRoom(room),
  });

  const watchedUseTtlock = Boolean(useWatch({ control, name: "useTtlock" }));

  const onSubmit = handleSubmit(async (values) => {
    try {
      const normalizedType = values.type.trim();
      const matchedRoomType = data.roomTypes.find(
        (item) =>
          item.propertyId === room.propertyId &&
          item.name.toLowerCase() === normalizedType.toLowerCase(),
      );
      const currentRoomType = data.roomTypes.find(
        (item) => item.id === room.roomTypeId,
      );
      const resolvedSizeSqm =
        typeof values.sizeSqm === "number" && Number.isFinite(values.sizeSqm)
          ? values.sizeSqm
          : 0;
      const amenities = values.amenities
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      let targetRoomTypeId = matchedRoomType?.id ?? room.roomTypeId;
      if (!matchedRoomType) {
        const newTypeId = crypto.randomUUID();
        await upsertRoomType({
          id: newTypeId,
          propertyId: room.propertyId,
          name: normalizedType,
          description:
            currentRoomType?.description ??
            `${normalizedType} units at this property.`,
          capacity: values.capacity,
          bedConfiguration:
            currentRoomType?.bedConfiguration ??
            "Contact property for bed setup.",
          sizeSqm: resolvedSizeSqm,
          baseRate: values.ratePerNight,
          amenities,
          photos: currentRoomType?.photos ?? [],
        });
        targetRoomTypeId = newTypeId;
      } else if (
        matchedRoomType.baseRate !== values.ratePerNight ||
        matchedRoomType.capacity !== values.capacity ||
        matchedRoomType.sizeSqm !== resolvedSizeSqm
      ) {
        await upsertRoomType({
          ...matchedRoomType,
          baseRate: values.ratePerNight,
          capacity: values.capacity,
          sizeSqm: resolvedSizeSqm,
        });
      }

      await upsertRoom({
        ...room,
        roomTypeId: targetRoomTypeId,
        name: values.name,
        type: normalizedType,
        floor: values.floor,
        capacity: values.capacity,
        ratePerNight: values.ratePerNight,
        sizeSqm: resolvedSizeSqm,
        status: values.status,
        readinessNote: values.readinessNote,
        amenities,
        ttlockLockId: values.useTtlock ? (values.ttlockLockId ?? null) : null,
      });
      toast.success("Room updated", {
        description: `${values.name} and its storefront pricing were updated.`,
      });
      onClose();
    } catch (error) {
      toast.error("Could not save room", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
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

  return (
    <>
      <Dialog
        open
        onClose={requestClose}
        title={`Edit ${room.name}`}
        titleClassName="font-heading text-xl font-normal"
        headerMeta={
          <span className="text-[11px] text-muted">
            Required fields marked with <span className="text-danger">*</span>
          </span>
        }
        description={propertyName}
        size="lg"
        bodyClassName="overflow-y-auto p-0"
        footerClassName="justify-between"
        footer={
          <>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={isSubmitting || deleting}
                onClick={() => {
                  const nextArchived = !room.archived;
                  void upsertRoom({ ...room, archived: nextArchived })
                    .then(() => {
                      toast.success(
                        nextArchived ? "Room archived" : "Room restored",
                        {
                          description: nextArchived
                            ? `${room.name} is now hidden from active operations and public storefronts.`
                            : `${room.name} is back in active operations.`,
                        },
                      );
                      onClose();
                    })
                    .catch((error) => {
                      toast.error("Could not update archive status", {
                        description: userFacingError(
                          error,
                          "Try again shortly.",
                        ),
                      });
                    });
                }}
              >
                {room.archived ? (
                  <>
                    <ArchiveRestore className="size-3.5" aria-hidden />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="size-3.5" aria-hidden />
                    Archive
                  </>
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:bg-danger/8 hover:text-danger"
                disabled={isSubmitting || deleting}
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 className="size-3.5" aria-hidden />
                Delete room
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={isSubmitting || deleting}
                onClick={requestClose}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="room-edit-form"
                variant="primary"
                size="sm"
                loading={isSubmitting}
                disabled={!isDirty || deleting}
              >
                {isSubmitting ? "Saving…" : "Save room"}
              </Button>
            </div>
          </>
        }
      >
        <form
          id="room-edit-form"
          onSubmit={onSubmit}
          noValidate
          className="divide-y divide-line"
        >
          <section className="space-y-4 px-5 py-5 sm:px-6">
            <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Unit identity
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Room name"
                htmlFor="room-name"
                required
                error={errors.name?.message}
              >
                <Input
                  id="room-name"
                  invalid={Boolean(errors.name)}
                  {...register("name")}
                />
              </Field>
              <Field
                label="Room type"
                htmlFor="room-type"
                required
                error={errors.type?.message}
              >
                <Input
                  id="room-type"
                  invalid={Boolean(errors.type)}
                  {...register("type")}
                />
              </Field>
              <Field
                label="Floor / location"
                htmlFor="room-floor"
                hint="Optional"
                error={errors.floor?.message}
              >
                <Input
                  id="room-floor"
                  invalid={Boolean(errors.floor)}
                  {...register("floor")}
                />
              </Field>
              <Field
                label="Capacity"
                htmlFor="room-capacity"
                required
                error={errors.capacity?.message}
              >
                <div className="relative">
                  <Input
                    id="room-capacity"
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
                htmlFor="room-rate"
                required
                error={errors.ratePerNight?.message}
              >
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted">
                    ₱
                  </span>
                  <Input
                    id="room-rate"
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
                htmlFor="room-size"
                hint="Optional"
                error={errors.sizeSqm?.message}
              >
                <div className="relative">
                  <Input
                    id="room-size"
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
                htmlFor="room-amenities"
                error={errors.amenities?.message}
                hint="Optional · comma-separated"
                className="sm:col-span-2"
              >
                <Input
                  id="room-amenities"
                  invalid={Boolean(errors.amenities)}
                  {...register("amenities")}
                />
              </Field>
            </div>
          </section>

          <section className="space-y-4 px-5 py-5 sm:px-6">
            <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Housekeeping
            </h3>
            <Field label="Status" htmlFor="room-status" required>
              <Select id="room-status" {...register("status")}>
                <option value="ready">Ready</option>
                <option value="occupied">Occupied</option>
                <option value="cleaning">Cleaning</option>
                <option value="maintenance">Maintenance</option>
                <option value="blocked">Blocked</option>
              </Select>
            </Field>
            <Field
              label="Readiness note"
              htmlFor="room-note"
              error={errors.readinessNote?.message}
            >
              <Textarea
                id="room-note"
                placeholder="Ready for arrival, linen replacement, AC repair…"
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
                  htmlFor="room-ttlock-lock-id"
                  required
                  hint="Provisions a booking-hour passcode via TTLock gateway"
                  error={errors.ttlockLockId?.message}
                >
                  <Input
                    id="room-ttlock-lock-id"
                    type="number"
                    min={1}
                    placeholder="e.g. 555111"
                    className="tabular-nums"
                    invalid={Boolean(errors.ttlockLockId)}
                    {...register("ttlockLockId", {
                      setValueAs: (value: unknown) =>
                        value === "" || value === null || value === undefined
                          ? undefined
                          : Number(value),
                    })}
                  />
                </Field>
              ) : null}
            </div>
          </section>
        </form>
      </Dialog>

      <ConfirmationDialog
        open={confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onClose();
        }}
        title="Discard unsaved changes?"
        description={`You have unsaved edits for ${room.name}. Closing now will discard them.`}
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        tone="danger"
      >
        <p className="text-xs leading-5 text-muted">
          Existing room settings will remain unchanged.
        </p>
      </ConfirmationDialog>

      <ConfirmationDialog
        open={confirmDeleteOpen}
        onClose={() => {
          if (!deleting) {
            setConfirmDeleteOpen(false);
          }
        }}
        onConfirm={() => {
          setDeleting(true);
          void deleteRoom(room.id)
            .then(() => {
              toast.success("Room deleted", {
                description: `${room.name} was removed from this property.`,
              });
              setConfirmDeleteOpen(false);
              onClose();
            })
            .catch((error) => {
              toast.error("Could not delete room", {
                description: userFacingError(error, "Try again shortly."),
              });
            })
            .finally(() => setDeleting(false));
        }}
        title={`Delete ${room.name}?`}
        description="Rooms with existing reservation records cannot be deleted; set their status to blocked instead."
        confirmLabel={deleting ? "Deleting…" : "Delete room"}
        cancelLabel="Cancel"
        tone="danger"
        loading={deleting}
      />
    </>
  );
}

const quickStatuses: Array<{
  value: RoomStatus;
  label: string;
  icon: React.ReactNode;
}> = [
  {
    value: "ready",
    label: "Mark ready",
    icon: <CircleCheck className="size-3.5" aria-hidden />,
  },
  {
    value: "cleaning",
    label: "Mark cleaning",
    icon: <Paintbrush className="size-3.5" aria-hidden />,
  },
  {
    value: "maintenance",
    label: "Mark maintenance",
    icon: <Hammer className="size-3.5" aria-hidden />,
  },
];

export function RoomsView({
  initialPropertyId,
  initialCreateOpen = false,
}: {
  initialPropertyId?: string;
  initialCreateOpen?: boolean;
} = {}) {
  const { data, ready, updateRoomReadiness } = useAppData();
  const { isAdminOrOwner } = useActiveOrganizationRole();
  const { selectedPropertyId } = usePropertyFilter();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [categoryQuery, setCategoryQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [blockRoom, setBlockRoom] = useState<Room | null>(null);
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
  const [categoriesDrawerOpen, setCategoriesDrawerOpen] = useState(false);
  const [categoryDialogState, setCategoryDialogState] = useState<
    { mode: "create" } | { mode: "edit"; roomType: RoomType } | null
  >(null);
  const today = useToday();

  const rooms = useMemo(
    () =>
      data.rooms
        .filter(
          (room) =>
            selectedPropertyId === "all" ||
            room.propertyId === selectedPropertyId,
        )
        .filter((room) =>
          status === "archived"
            ? Boolean(room.archived)
            : !room.archived && (status === "all" || room.status === status),
        )
        .filter((room) => {
          const term = query.trim().toLowerCase();
          if (!term) {
            return true;
          }
          const property = data.properties.find(
            (item) => item.id === room.propertyId,
          );
          return [room.name, room.type, room.floor, property?.name ?? ""].some(
            (value) => value.toLowerCase().includes(term),
          );
        }),
    [data.rooms, data.properties, selectedPropertyId, status, query],
  );

  const scopedRoomTypes = useMemo(
    () =>
      data.roomTypes
        .filter(
          (roomType) =>
            selectedPropertyId === "all" ||
            roomType.propertyId === selectedPropertyId,
        )
        .filter((roomType) => {
          const term = categoryQuery.trim().toLowerCase();
          if (!term) {
            return true;
          }
          const property = data.properties.find(
            (item) => item.id === roomType.propertyId,
          );
          return [
            roomType.name,
            roomType.bedConfiguration,
            roomType.description,
            property?.name ?? "",
          ].some((value) => value.toLowerCase().includes(term));
        }),
    [data.roomTypes, data.properties, selectedPropertyId, categoryQuery],
  );

  const pagination = usePagination(rooms, {
    resetKey: `${query}|${status}|${selectedPropertyId}`,
  });

  // Hooks must run before the early return below, or React sees a different
  // number of hooks once the data has loaded.
  const defaultPropertyId = useMemo(() => {
    if (
      initialPropertyId &&
      data.properties.some((property) => property.id === initialPropertyId)
    ) {
      return initialPropertyId;
    }
    if (selectedPropertyId !== "all") {
      return selectedPropertyId;
    }
    return data.properties[0]?.id ?? "";
  }, [data.properties, initialPropertyId, selectedPropertyId]);

  const isLoading = !ready;

  const editingRoom = data.rooms.find((room) => room.id === editingId);
  const editingProperty = data.properties.find(
    (property) => property.id === editingRoom?.propertyId,
  );
  const scopedRooms = data.rooms.filter(
    (room) =>
      selectedPropertyId === "all" || room.propertyId === selectedPropertyId,
  );
  const activeScopedRooms = scopedRooms.filter((room) => !room.archived);
  const archivedScopedCount = scopedRooms.length - activeScopedRooms.length;
  const statusCounts = activeScopedRooms.reduce<Record<string, number>>(
    (counts, room) => {
      counts[room.status] = (counts[room.status] ?? 0) + 1;
      return counts;
    },
    {},
  );

  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy={isLoading || undefined}
      aria-label={isLoading ? "Loading rooms" : undefined}
    >
      <PageHeader
        variant="full-bleed"
        eyebrow="Portfolio"
        title="Rooms"
        actions={
          isAdminOrOwner ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCategoriesDrawerOpen(true)}
                className="text-xs text-muted hover:text-ink"
              >
                <Layers className="size-3.5" aria-hidden />
                Categories
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCreateOpen(true)}
                disabled={!data.properties.length}
                className="text-xs"
              >
                <Plus className="size-3.5" aria-hidden />
                Add room
              </Button>
            </div>
          ) : null
        }
      />

      <FilterToolbar
        tabListLabel="Room status filters"
        value={status}
        onChange={setStatus}
        tabs={[
          { value: "all", label: "All", count: activeScopedRooms.length },
          {
            value: "ready",
            label: "Ready",
            count: statusCounts.ready ?? 0,
          },
          {
            value: "occupied",
            label: "Occupied",
            count: statusCounts.occupied ?? 0,
          },
          {
            value: "cleaning",
            label: "Cleaning",
            count: statusCounts.cleaning ?? 0,
          },
          {
            value: "maintenance",
            label: "Maintenance",
            count: statusCounts.maintenance ?? 0,
          },
          {
            value: "blocked",
            label: "Blocked",
            count: statusCounts.blocked ?? 0,
          },
          {
            value: "archived",
            label: "Archived",
            count: archivedScopedCount,
          },
        ]}
      >
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search rooms…"
          aria-label="Search rooms"
          className="w-full lg:w-72"
          inputClassName="h-8 pl-8 text-base sm:text-xs"
        />
      </FilterToolbar>

      {isLoading ? (
        <TableRowsSkeleton />
      ) : rooms.length ? (
        <>
          <Table variant="full-bleed">
            <Thead>
              <tr>
                <Th>Room</Th>
                <Th>Property</Th>
                <Th>Capacity</Th>
                <Th>Nightly rate</Th>
                <Th>Status</Th>
                <Th>Readiness</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </Thead>
            <Tbody>
              {pagination.items.map((room) => {
                const nextBlock = data.roomBlocks.find(
                  (block) =>
                    block.roomId === room.id && today && block.to > today,
                );
                const property = data.properties.find(
                  (item) => item.id === room.propertyId,
                );
                const roomName = room.name?.trim() ?? "";
                const roomMeta = [
                  room.type?.trim(),
                  room.floor?.trim(),
                  typeof room.sizeSqm === "number" &&
                  Number.isFinite(room.sizeSqm) &&
                  room.sizeSqm > 0
                    ? `${room.sizeSqm} sqm`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ");
                const propertyName = property?.name?.trim() ?? "";
                const hasCapacity =
                  typeof room.capacity === "number" &&
                  Number.isFinite(room.capacity);
                const hasRate =
                  typeof room.ratePerNight === "number" &&
                  Number.isFinite(room.ratePerNight);
                const readinessNote = room.readinessNote?.trim() ?? "";

                return (
                  <Tr key={room.id}>
                    <Td>
                      <p
                        title={roomName || undefined}
                        className="max-w-[260px] truncate text-[13px] font-medium text-ink"
                      >
                        {roomName || "—"}
                      </p>
                      <p
                        title={roomMeta || undefined}
                        className="mt-0.5 max-w-[260px] truncate text-[11px] text-muted"
                      >
                        {roomMeta || "—"}
                      </p>
                    </Td>
                    <Td>
                      <p
                        title={propertyName || undefined}
                        className="max-w-[240px] truncate text-[13px] text-muted"
                      >
                        {propertyName || "—"}
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap text-[13px] text-muted tabular-nums">
                      {hasCapacity ? `${room.capacity} guests` : "—"}
                    </Td>
                    <Td className="whitespace-nowrap text-[13px] font-medium text-ink tabular-nums">
                      {hasRate ? formatCurrency(room.ratePerNight) : "—"}
                    </Td>
                    <Td className="whitespace-nowrap">
                      <StatusBadge status={room.status} variant="flat" />
                      {nextBlock ? (
                        <p className="mt-1 text-[11px] text-muted tabular-nums">
                          Blocked {formatDate(nextBlock.from)} –{" "}
                          {formatDate(nextBlock.to)}
                        </p>
                      ) : null}
                    </Td>
                    <Td className="whitespace-nowrap">
                      <p
                        title={readinessNote || undefined}
                        className="max-w-[220px] truncate text-[13px] text-ink"
                      >
                        {readinessNote || "—"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                        {room.lastInspectedAt
                          ? formatDateTime(room.lastInspectedAt)
                          : "—"}
                      </p>
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-3">
                        {isAdminOrOwner ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setBlockRoom(room)}
                              className="cursor-pointer text-xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
                            >
                              Block dates
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(room.id)}
                              className="cursor-pointer text-xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
                            >
                              Edit
                            </button>
                          </>
                        ) : null}
                        <DropdownMenu
                          label="Status"
                          size="sm"
                          variant="ghost"
                          triggerClassName="h-7 rounded-control px-1.5 text-xs font-medium text-muted hover:bg-canvas hover:text-ink"
                          items={[
                            ...quickStatuses.map((item) => ({
                              label: item.label,
                              icon: item.icon,
                              disabled: room.status === item.value,
                              onSelect: () => {
                                void updateRoomReadiness(room.id, {
                                  status: item.value,
                                })
                                  .then(() => {
                                    toast.success(
                                      `${room.name} marked ${item.value}`,
                                    );
                                  })
                                  .catch((error) => {
                                    toast.error("Could not update status", {
                                      description: userFacingError(
                                        error,
                                        "Try again shortly.",
                                      ),
                                    });
                                  });
                              },
                            })),
                            {
                              label: "Mark occupied",
                              icon: (
                                <BedDouble className="size-3.5" aria-hidden />
                              ),
                              disabled: room.status === "occupied",
                              onSelect: () => {
                                void updateRoomReadiness(room.id, {
                                  status: "occupied",
                                })
                                  .then(() => {
                                    toast.success(
                                      `${room.name} marked occupied`,
                                    );
                                  })
                                  .catch((error) => {
                                    toast.error("Could not update status", {
                                      description: userFacingError(
                                        error,
                                        "Try again shortly.",
                                      ),
                                    });
                                  });
                              },
                            },
                          ]}
                        />
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </Tbody>
          </Table>
          <Pagination
            variant="full-bleed"
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            pageSize={pagination.pageSize}
            rangeStart={pagination.rangeStart}
            rangeEnd={pagination.rangeEnd}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            label="Room pagination"
          />
        </>
      ) : (
        <div className="border-b border-line bg-surface px-6 py-10 sm:px-7">
          <DataEmptyState
            hasFilters={Boolean(query.trim()) || status !== "all"}
            onResetFilters={() => {
              setQuery("");
              setStatus("all");
            }}
            emptyTitle="No rooms yet"
            emptyDescription="Add a room to a property to track readiness and nightly rates."
            emptyAction={
              isAdminOrOwner && data.properties.length ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-3.5" aria-hidden />
                  Add room
                </Button>
              ) : undefined
            }
            filteredIcon={<Search className="size-4" aria-hidden />}
            filteredTitle="No rooms match"
            filteredDescription="Adjust the status or search term to see more rooms."
          />
        </div>
      )}

      <Drawer
        open={categoriesDrawerOpen && !categoryDialogState}
        onClose={() => setCategoriesDrawerOpen(false)}
        title="Room categories"
        description="Optional — edit shared storefront details, bed configurations, and photos for identical units."
        bodyClassName="overflow-y-auto p-0"
        footerClassName="justify-between"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCategoriesDrawerOpen(false)}
            >
              Close
            </Button>
            {isAdminOrOwner ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCategoryDialogState({ mode: "create" })}
                disabled={!data.properties.length}
                className="text-xs"
              >
                <Plus className="size-3.5" aria-hidden />
                Add category
              </Button>
            ) : null}
          </>
        }
      >
        <div className="border-b border-line bg-canvas/40 px-5 py-3">
          <SearchInput
            value={categoryQuery}
            onChange={(event) => setCategoryQuery(event.target.value)}
            placeholder="Search categories…"
            aria-label="Search room categories"
            className="w-full"
            inputClassName="h-8 pl-8 text-base sm:text-xs"
          />
        </div>
        {scopedRoomTypes.length ? (
          <ul className="divide-y divide-line">
            {scopedRoomTypes.map((roomType) => {
              const property = data.properties.find(
                (item) => item.id === roomType.propertyId,
              );
              const unitCount = data.rooms.filter(
                (room) => room.roomTypeId === roomType.id,
              ).length;
              const meta = [
                property?.name ?? "",
                `${roomType.capacity} guests`,
                formatCurrency(roomType.baseRate),
                `${unitCount} ${unitCount === 1 ? "unit" : "units"}`,
              ]
                .filter(Boolean)
                .join(" · ");
              const details = [
                roomType.bedConfiguration,
                roomType.sizeSqm > 0 ? `${roomType.sizeSqm} sqm` : "",
                roomType.photos.length
                  ? `${roomType.photos.length} ${roomType.photos.length === 1 ? "photo" : "photos"}`
                  : "",
              ]
                .filter(Boolean)
                .join(" · ");

              return (
                <li
                  key={roomType.id}
                  className="flex items-start justify-between gap-4 px-5 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-ink">
                      {roomType.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted tabular-nums">
                      {meta}
                    </p>
                    {details ? (
                      <p className="mt-0.5 truncate text-[11px] text-muted">
                        {details}
                      </p>
                    ) : null}
                  </div>
                  {isAdminOrOwner ? (
                    <button
                      type="button"
                      onClick={() =>
                        setCategoryDialogState({
                          mode: "edit",
                          roomType,
                        })
                      }
                      className="shrink-0 cursor-pointer text-xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
                    >
                      Edit
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="px-5 py-10">
            <DataEmptyState
              hasFilters={Boolean(categoryQuery.trim())}
              onResetFilters={() => setCategoryQuery("")}
              emptyTitle="No room categories yet"
              emptyDescription="Categories are created automatically when you add rooms, or you can create one here."
              emptyAction={
                isAdminOrOwner && data.properties.length ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCategoryDialogState({ mode: "create" })}
                  >
                    <Plus className="size-3.5" aria-hidden />
                    Add category
                  </Button>
                ) : undefined
              }
              filteredIcon={<Search className="size-4" aria-hidden />}
              filteredTitle="No categories match"
              filteredDescription="Adjust your search term or property filter."
            />
          </div>
        )}
      </Drawer>

      {blockRoom ? (
        <RoomBlocksDialog room={blockRoom} onClose={() => setBlockRoom(null)} />
      ) : null}
      {editingRoom ? (
        <RoomEditDialog
          key={editingRoom.id}
          room={editingRoom}
          propertyName={editingProperty?.name ?? "Room settings"}
          onClose={() => setEditingId(null)}
        />
      ) : null}
      <RoomCreateDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultPropertyId={defaultPropertyId}
      />
      {categoryDialogState ? (
        <RoomTypeDialog
          key={
            categoryDialogState.mode === "edit"
              ? categoryDialogState.roomType.id
              : "create-category"
          }
          roomType={
            categoryDialogState.mode === "edit"
              ? categoryDialogState.roomType
              : null
          }
          defaultPropertyId={defaultPropertyId}
          onClose={() => setCategoryDialogState(null)}
        />
      ) : null}
    </div>
  );
}

export function RoomsViewFromLocation() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const deskHref = useHostDeskHref();
  const { setSelectedPropertyId } = usePropertyFilter();
  // Capture deep-link params once so clearing the URL with router.replace()
  // does not remount RoomsView and immediately close the modal.
  const paramPropertyId = searchParams.get("propertyId")?.trim() || undefined;
  const paramOpenCreate = searchParams.get("addRoom") === "1";

  const [launch, setLaunch] = useState(() => ({
    propertyId: paramPropertyId,
    openCreate: paramOpenCreate,
    key: paramOpenCreate ? 1 : 0,
  }));
  const [seenOpenParam, setSeenOpenParam] = useState(paramOpenCreate);

  if (paramOpenCreate !== seenOpenParam) {
    setSeenOpenParam(paramOpenCreate);
    if (paramOpenCreate) {
      setLaunch((prev) => ({
        propertyId: paramPropertyId,
        openCreate: true,
        key: prev.key + 1,
      }));
    }
  }

  useEffect(() => {
    if (!paramOpenCreate && !paramPropertyId) {
      return;
    }
    if (paramPropertyId) {
      setSelectedPropertyId(paramPropertyId);
    }
    router.replace(deskHref("/rooms"), { scroll: false });
  }, [
    deskHref,
    paramOpenCreate,
    paramPropertyId,
    router,
    setSelectedPropertyId,
  ]);

  return (
    <RoomsView
      key={launch.key}
      initialPropertyId={launch.propertyId}
      initialCreateOpen={launch.openCreate}
    />
  );
}
