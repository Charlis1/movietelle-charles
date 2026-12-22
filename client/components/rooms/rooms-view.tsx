"use client";

import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { RoomBlocksDialog } from "@/components/rooms/room-blocks-dialog";
import { RoomCreateDialog } from "@/components/rooms/room-create-dialog";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu } from "@/components/ui/dropdown";
import { DataEmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, SearchInput, Select, Textarea } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { PageSkeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { usePagination } from "@/hooks/use-pagination";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import type { Room, RoomStatus } from "@/types/domain";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  BedDouble,
  Building2,
  CircleCheck,
  Hammer,
  Paintbrush,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
} from "lucide-react";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const roomSchema = z.object({
  name: z.string().trim().min(2, "Enter a room name."),
  type: z.string().trim().min(2, "Enter a room type."),
  floor: z.string().trim().min(1, "Enter a floor or location."),
  capacity: z
    .number({ error: "Enter a number of guests." })
    .int("Use whole guests.")
    .min(1, "Capacity must be at least one.")
    .max(20, "Capacity cannot exceed 20."),
  ratePerNight: z
    .number({ error: "Enter a nightly rate." })
    .min(0, "Rate cannot be negative."),
  sizeSqm: z
    .number({ error: "Enter the room size." })
    .min(1, "Size must be at least 1 sqm."),
  status: z.enum(["ready", "occupied", "cleaning", "maintenance", "blocked"]),
  readinessNote: z.string().trim().max(200, "Keep notes under 200 characters."),
  amenities: z.string().trim().min(2, "List at least one amenity."),
});

type RoomFormValues = z.infer<typeof roomSchema>;

function valuesFromRoom(room: Room): RoomFormValues {
  return {
    name: room.name,
    type: room.type,
    floor: room.floor,
    capacity: room.capacity,
    ratePerNight: room.ratePerNight,
    sizeSqm: room.sizeSqm,
    status: room.status,
    readinessNote: room.readinessNote,
    amenities: room.amenities.join(", "),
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
  const { upsertRoom } = useAppData();
  const { toast } = useToast();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<RoomFormValues>({
    resolver: zodResolver(roomSchema),
    mode: "onBlur",
    defaultValues: valuesFromRoom(room),
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await upsertRoom({
        ...room,
        name: values.name,
        type: values.type,
        floor: values.floor,
        capacity: values.capacity,
        ratePerNight: values.ratePerNight,
        sizeSqm: values.sizeSqm,
        status: values.status,
        readinessNote: values.readinessNote,
        amenities: values.amenities
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
      });
      toast.success("Room updated", {
        description: `${values.name} now shows the saved details.`,
      });
      onClose();
    } catch (error) {
      toast.error("Could not save room", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Edit ${room.name}`}
      description={propertyName}
      size="lg"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="room-edit-form"
            variant="primary"
            size="sm"
            loading={isSubmitting}
            disabled={!isDirty}
          >
            {isSubmitting ? "Saving…" : "Save room"}
          </Button>
        </>
      }
    >
      <form
        id="room-edit-form"
        onSubmit={onSubmit}
        noValidate
        className="space-y-5"
      >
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
            required
            error={errors.floor?.message}
          >
            <Input
              id="room-floor"
              invalid={Boolean(errors.floor)}
              {...register("floor")}
            />
          </Field>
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
            label="Capacity"
            htmlFor="room-capacity"
            required
            error={errors.capacity?.message}
          >
            <Input
              id="room-capacity"
              type="number"
              min={1}
              max={20}
              invalid={Boolean(errors.capacity)}
              {...register("capacity", { valueAsNumber: true })}
            />
          </Field>
          <Field
            label="Size (sqm)"
            htmlFor="room-size"
            required
            error={errors.sizeSqm?.message}
          >
            <Input
              id="room-size"
              type="number"
              min={1}
              invalid={Boolean(errors.sizeSqm)}
              {...register("sizeSqm", { valueAsNumber: true })}
            />
          </Field>
          <Field
            label="Nightly rate (PHP)"
            htmlFor="room-rate"
            required
            error={errors.ratePerNight?.message}
          >
            <Input
              id="room-rate"
              type="number"
              min={0}
              invalid={Boolean(errors.ratePerNight)}
              {...register("ratePerNight", { valueAsNumber: true })}
            />
          </Field>
          <Field
            label="Amenities"
            htmlFor="room-amenities"
            required
            error={errors.amenities?.message}
            hint="Comma-separated"
          >
            <Input
              id="room-amenities"
              invalid={Boolean(errors.amenities)}
              {...register("amenities")}
            />
          </Field>
        </div>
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
      </form>
    </Dialog>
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
  const { data, ready, upsertRoom } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const { toast } = useToast();
  const deskHref = useHostDeskHref();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [blockRoom, setBlockRoom] = useState<Room | null>(null);
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
  const today = useToday();

  const rooms = useMemo(
    () =>
      data.rooms
        .filter(
          (room) =>
            selectedPropertyId === "all" ||
            room.propertyId === selectedPropertyId,
        )
        .filter((room) => status === "all" || room.status === status)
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

  if (!ready) {
    return <PageSkeleton />;
  }

  const editingRoom = data.rooms.find((room) => room.id === editingId);
  const editingProperty = data.properties.find(
    (property) => property.id === editingRoom?.propertyId,
  );
  const statusCounts = data.rooms.reduce<Record<string, number>>(
    (counts, room) => {
      counts[room.status] = (counts[room.status] ?? 0) + 1;
      return counts;
    },
    {},
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Portfolio"
        title="Rooms"
        description="Track readiness, nightly rates, and occupancy status across every unit."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreateOpen(true)}
              disabled={!data.properties.length}
            >
              <Plus className="size-3.5" aria-hidden />
              Add room
            </Button>
            <Link
              href={deskHref("/admin/properties")}
              className={buttonStyles({ size: "sm", className: "text-xs" })}
            >
              <Building2 className="size-3.5" aria-hidden />
              Properties
            </Link>
          </div>
        }
      />

      <Card className="grid divide-y divide-line sm:grid-cols-3 lg:grid-cols-5">
        {(
          [
            {
              value: "ready",
              label: "Ready",
              icon: CircleCheck,
              tone: "success",
            },
            {
              value: "occupied",
              label: "Occupied",
              icon: BedDouble,
              tone: "info",
            },
            {
              value: "cleaning",
              label: "Cleaning",
              icon: Paintbrush,
              tone: "warning",
            },
            {
              value: "maintenance",
              label: "Maintenance",
              icon: Hammer,
              tone: "danger",
            },
            {
              value: "blocked",
              label: "Blocked",
              icon: ShieldAlert,
              tone: "neutral",
            },
          ] as const
        ).map((item) => (
          <StatCard
            key={item.value}
            compact
            label={item.label}
            value={statusCounts[item.value] ?? 0}
            icon={item.icon}
            tone={item.tone}
            selected={status === item.value}
            onClick={() =>
              setStatus(status === item.value ? "all" : item.value)
            }
          />
        ))}
      </Card>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              aria-label="Filter rooms by status"
              className="w-44"
            >
              <option value="all">All statuses</option>
              <option value="ready">Ready</option>
              <option value="occupied">Occupied</option>
              <option value="cleaning">Cleaning</option>
              <option value="maintenance">Maintenance</option>
              <option value="blocked">Blocked</option>
            </Select>
            <Badge tone="neutral">{rooms.length} shown</Badge>
          </div>
          <SearchInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search rooms…"
            aria-label="Search rooms"
            className="w-full sm:w-64"
          />
        </div>
        {rooms.length ? (
          <>
            <Table>
              <Thead>
                <tr>
                  <Th>Room</Th>
                  <Th>Property</Th>
                  <Th>Capacity</Th>
                  <Th>Rate</Th>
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
                  return (
                    <Tr key={room.id}>
                      <Td>
                        <p className="text-[13px] font-medium text-ink">
                          {room.name}
                        </p>
                        <p className="text-[11px] text-muted">
                          {room.type} · {room.floor} · {room.sizeSqm} sqm
                        </p>
                      </Td>
                      <Td className="text-[13px] text-muted">
                        {property?.name ?? "—"}
                      </Td>
                      <Td className="text-[13px] text-muted">
                        {room.capacity} guests
                      </Td>
                      <Td className="text-[13px] font-medium text-ink">
                        {formatCurrency(room.ratePerNight)}
                      </Td>
                      <Td>
                        <StatusBadge status={room.status} />
                        {nextBlock && (
                          <p className="mt-1 text-xs text-muted">
                            Blocked {formatDate(nextBlock.from)} until{" "}
                            {formatDate(nextBlock.to)}
                          </p>
                        )}
                      </Td>
                      <Td>
                        <p className="max-w-44 truncate text-[12px] text-muted">
                          {room.readinessNote}
                        </p>
                        <p className="text-[10px] text-muted">
                          {formatDateTime(room.lastInspectedAt)}
                        </p>
                      </Td>
                      <Td className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setBlockRoom(room)}
                          >
                            Block dates
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setEditingId(room.id)}
                          >
                            <Pencil className="size-3.5" aria-hidden />
                            Edit
                          </Button>
                          <DropdownMenu
                            label="Status"
                            size="sm"
                            variant="ghost"
                            items={[
                              ...quickStatuses.map((item) => ({
                                label: item.label,
                                icon: item.icon,
                                disabled: room.status === item.value,
                                onSelect: () => {
                                  void upsertRoom({
                                    ...room,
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
                                  void upsertRoom({
                                    ...room,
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
          <DataEmptyState
            hasFilters={Boolean(query.trim()) || status !== "all"}
            onResetFilters={() => {
              setQuery("");
              setStatus("all");
            }}
            emptyTitle="No rooms yet"
            emptyDescription="Add a room to a property to track readiness and nightly rates."
            emptyAction={
              data.properties.length ? (
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="size-3.5" aria-hidden />
                  Add room
                </Button>
              ) : undefined
            }
            filteredIcon={<Search className="size-4" aria-hidden />}
            filteredTitle="No rooms match"
            filteredDescription="Adjust the status or search term to see more rooms."
          />
        )}
      </Card>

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
    </div>
  );
}

export function RoomsViewFromLocation() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const deskHref = useHostDeskHref();
  // Capture deep-link params once so clearing the URL with router.replace()
  // does not remount RoomsView and immediately close the modal.
  const [initialLaunch] = useState(() => ({
    propertyId: searchParams.get("propertyId")?.trim() || undefined,
    openCreate: searchParams.get("addRoom") === "1",
  }));

  useEffect(() => {
    if (!initialLaunch.openCreate && !initialLaunch.propertyId) {
      return;
    }
    router.replace(deskHref("/rooms"), { scroll: false });
  }, [deskHref, initialLaunch.openCreate, initialLaunch.propertyId, router]);

  return (
    <RoomsView
      initialPropertyId={initialLaunch.propertyId}
      initialCreateOpen={initialLaunch.openCreate}
    />
  );
}
