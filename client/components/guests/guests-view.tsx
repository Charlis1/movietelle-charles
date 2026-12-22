"use client";

import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { DataEmptyState, ListErrorState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { PageSkeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { useActiveOrganizationSlug } from "@/services/http/organization-headers";
import { useServerList } from "@/hooks/use-server-list";
import { userFacingError } from "@/lib/api-error";
import { useQueryClient } from "@tanstack/react-query";
import { formatDate, formatShortDate } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import { fetchGuestsList } from "@/services/http/admin-lists-api";
import {
  buildGuestDirectory,
  type GuestDirectoryEntry,
} from "@/services/selectors";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  BadgeCheck,
  Building2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Search,
  ShieldAlert,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const guestSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the guest's full name."),
  email: z.email("Enter a valid email address."),
  phone: z.string().trim().min(7, "Enter a reachable phone number."),
  address: z.string().trim().min(4, "Enter the guest's address."),
  city: z.string().trim().min(2, "Enter the guest's city."),
  country: z.string().trim().min(2, "Enter the guest's country."),
  idType: z.string().trim().max(60, "Keep the ID type under 60 characters."),
  idNumber: z
    .string()
    .trim()
    .max(60, "Keep the ID number under 60 characters."),
  tags: z.string().trim().max(160, "Keep tags under 160 characters."),
});

type GuestFormValues = z.infer<typeof guestSchema>;

function valuesFromGuest(entry: GuestDirectoryEntry): GuestFormValues {
  return {
    fullName: entry.guest.fullName,
    email: entry.guest.email,
    phone: entry.guest.phone,
    address: entry.guest.address,
    city: entry.guest.city,
    country: entry.guest.country,
    idType: entry.guest.idType ?? "",
    idNumber: entry.guest.idNumber ?? "",
    tags: entry.guest.tags.join(", "),
  };
}

function GuestProfileDrawer({
  entry,
  onClose,
}: {
  entry: GuestDirectoryEntry;
  onClose: () => void;
}) {
  const { data, updateGuest } = useAppData();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<GuestFormValues>({
    resolver: zodResolver(guestSchema),
    mode: "onBlur",
    defaultValues: valuesFromGuest(entry),
  });

  useEffect(() => {
    reset(valuesFromGuest(entry));
  }, [entry, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await updateGuest({
        ...entry.guest,
        fullName: values.fullName,
        email: values.email,
        phone: values.phone,
        address: values.address,
        city: values.city,
        country: values.country,
        idType: values.idType || null,
        idNumber: values.idNumber || null,
        tags: values.tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
      });
      await queryClient.invalidateQueries({
        queryKey: ["admin-list", "guests"],
      });
      toast.success("Guest profile saved", {
        description: `${values.fullName}'s contact details were updated.`,
      });
      onClose();
    } catch (error) {
      toast.error("Could not save guest", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  return (
    <Drawer
      open
      onClose={onClose}
      title="Guest profile"
      description={entry.guest.email}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => reset(valuesFromGuest(entry))}
            disabled={!isDirty}
          >
            Reset form
          </Button>
          <Button
            type="submit"
            form="guest-profile-form"
            size="sm"
            loading={isSubmitting}
            disabled={!isDirty}
          >
            Save profile
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="flex items-start gap-3">
          <Avatar name={entry.guest.fullName} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold text-ink">
              {entry.guest.fullName}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {entry.guest.tags.length ? (
                entry.guest.tags.map((tag) => (
                  <Badge key={tag} tone="primary">
                    {tag}
                  </Badge>
                ))
              ) : (
                <Badge tone="neutral">No tags</Badge>
              )}
              {entry.idOnFile ? (
                <Badge tone="success">
                  <BadgeCheck className="size-3" aria-hidden />
                  ID on file
                </Badge>
              ) : (
                <Badge tone="warning">ID pending</Badge>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-control border border-line bg-canvas/60 p-3">
          <div>
            <p className="text-lg font-semibold text-ink">
              {entry.reservations.length}
            </p>
            <p className="text-[10px] text-muted">Total stays</p>
          </div>
          <div>
            <p className="text-lg font-semibold text-ink">
              {entry.completedCount}
            </p>
            <p className="text-[10px] text-muted">Completed</p>
          </div>
          <div>
            <p className="text-lg font-semibold text-ink">
              {formatCurrency(entry.totalSpend)}
            </p>
            <p className="text-[10px] text-muted">Paid total</p>
          </div>
        </div>

        <div className="flex flex-col gap-2 text-xs text-muted">
          <p className="flex items-center gap-2">
            <Mail className="size-3.5 shrink-0" aria-hidden />
            {entry.guest.email}
          </p>
          <p className="flex items-center gap-2">
            <Phone className="size-3.5 shrink-0" aria-hidden />
            {entry.guest.phone}
          </p>
          <p className="flex items-center gap-2">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            {entry.guest.address}, {entry.guest.city}, {entry.guest.country}
          </p>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold tracking-wide text-ink uppercase">
            Booking history
          </p>
          {entry.reservations.length ? (
            <div className="flex flex-col gap-2">
              {entry.reservations.slice(0, 5).map((reservation) => {
                const property = data.properties.find(
                  (item) => item.id === reservation.propertyId,
                );
                return (
                  <div
                    key={reservation.id}
                    className="flex items-center justify-between gap-3 rounded-control border border-line px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink">
                        {reservation.code}
                      </p>
                      <p className="truncate text-[11px] text-muted">
                        {property?.name ?? "Property"} ·{" "}
                        {formatShortDate(reservation.checkIn)} –{" "}
                        {formatShortDate(reservation.checkOut)}
                      </p>
                    </div>
                    <Badge
                      tone={
                        reservation.operationalStatus === "checked_out"
                          ? "neutral"
                          : "success"
                      }
                    >
                      {reservation.operationalStatus.replaceAll("_", " ")}
                    </Badge>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="rounded-control bg-canvas px-3 py-4 text-xs text-muted">
              No bookings match the current property scope.
            </p>
          )}
        </div>

        <div className="border-t border-line pt-5">
          <p className="text-sm font-semibold text-ink">Edit contact details</p>
          <p className="mt-1 text-xs leading-5 text-muted">
            ID fields are profile metadata only. Uploaded documents remain in
            the registration workflow and are never rendered in this panel.
          </p>
          <form
            id="guest-profile-form"
            onSubmit={onSubmit}
            noValidate
            className="mt-4 flex flex-col gap-4"
          >
            <Field
              label="Full name"
              htmlFor="guest-full-name"
              required
              error={errors.fullName?.message}
            >
              <Input
                id="guest-full-name"
                invalid={Boolean(errors.fullName)}
                {...register("fullName")}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Email"
                htmlFor="guest-email"
                required
                error={errors.email?.message}
              >
                <Input
                  id="guest-email"
                  type="email"
                  invalid={Boolean(errors.email)}
                  {...register("email")}
                />
              </Field>
              <Field
                label="Phone"
                htmlFor="guest-phone"
                required
                error={errors.phone?.message}
              >
                <Input
                  id="guest-phone"
                  invalid={Boolean(errors.phone)}
                  {...register("phone")}
                />
              </Field>
            </div>
            <Field
              label="Address"
              htmlFor="guest-address"
              required
              error={errors.address?.message}
            >
              <Input
                id="guest-address"
                invalid={Boolean(errors.address)}
                {...register("address")}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="City"
                htmlFor="guest-city"
                required
                error={errors.city?.message}
              >
                <Input
                  id="guest-city"
                  invalid={Boolean(errors.city)}
                  {...register("city")}
                />
              </Field>
              <Field
                label="Country"
                htmlFor="guest-country"
                required
                error={errors.country?.message}
              >
                <Input
                  id="guest-country"
                  invalid={Boolean(errors.country)}
                  {...register("country")}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="ID type"
                htmlFor="guest-id-type"
                hint="Optional reference only"
                error={errors.idType?.message}
              >
                <Input
                  id="guest-id-type"
                  placeholder="Passport, Philippine ID…"
                  invalid={Boolean(errors.idType)}
                  {...register("idType")}
                />
              </Field>
              <Field
                label="ID number"
                htmlFor="guest-id-number"
                hint="Use a masked value"
                error={errors.idNumber?.message}
              >
                <Input
                  id="guest-id-number"
                  placeholder="**** 4821"
                  invalid={Boolean(errors.idNumber)}
                  {...register("idNumber")}
                />
              </Field>
            </div>
            <Field
              label="Tags"
              htmlFor="guest-tags"
              hint="Comma-separated"
              error={errors.tags?.message}
            >
              <Input
                id="guest-tags"
                invalid={Boolean(errors.tags)}
                {...register("tags")}
              />
            </Field>
          </form>
        </div>
      </div>
    </Drawer>
  );
}

export function GuestsView({ initialGuestId }: { initialGuestId?: string }) {
  const deskHref = useHostDeskHref();
  const { data, ready } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const [query, setQuery] = useState("");
  const [idStatus, setIdStatus] = useState("all");
  const [profileId, setProfileId] = useState<string | null>(
    initialGuestId ?? null,
  );

  const activeHostSlug = useActiveOrganizationSlug();
  const listResetKey = `${activeHostSlug}|${query}|${idStatus}|${selectedPropertyId}`;
  const list = useServerList({
    enabled: ready,
    resetKey: listResetKey,
    queryKey: [
      "admin-list",
      "guests",
      activeHostSlug,
      query,
      idStatus,
      selectedPropertyId,
    ],
    fetchPage: (page, pageSize) =>
      fetchGuestsList({
        page,
        pageSize,
        query,
        idStatus,
        propertyId: selectedPropertyId,
      }),
  });

  const scoped = useMemo(
    () => buildGuestDirectory(data, { propertyId: selectedPropertyId }),
    [data, selectedPropertyId],
  );

  const summary = useMemo(
    () => ({
      total: scoped.length,
      verified: scoped.filter((entry) => entry.idOnFile).length,
      pending: scoped.filter((entry) => !entry.idOnFile).length,
      active: scoped.reduce((total, entry) => total + entry.activeCount, 0),
    }),
    [scoped],
  );

  if (!ready) {
    return <PageSkeleton />;
  }

  const profileEntry = scoped.find((entry) => entry.guest.id === profileId);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Portfolio"
        title="Guests"
        description="Review guest profiles, identity status, and stay history without exposing registration documents."
        actions={
          <Link
            href={deskHref("/reservations")}
            className={buttonStyles({ size: "sm", className: "text-xs" })}
          >
            <Building2 className="size-3.5" aria-hidden />
            Reservations
          </Link>
        }
      />

      <Card className="grid divide-y divide-line sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            {
              value: "all",
              label: "Profiles",
              count: summary.total,
              icon: Users,
              tone: "primary",
              filterable: false,
            },
            {
              value: "verified",
              label: "ID on file",
              count: summary.verified,
              icon: BadgeCheck,
              tone: "success",
              filterable: true,
            },
            {
              value: "pending",
              label: "ID pending",
              count: summary.pending,
              icon: ShieldAlert,
              tone: "warning",
              filterable: true,
            },
            {
              value: "active",
              label: "Active stays",
              count: summary.active,
              icon: Building2,
              tone: "info",
              filterable: false,
            },
          ] as const
        ).map((item) => (
          <StatCard
            key={item.value}
            compact
            label={item.label}
            value={item.count}
            icon={item.icon}
            tone={item.tone}
            selected={idStatus === item.value}
            onClick={
              item.filterable
                ? () =>
                    setIdStatus(idStatus === item.value ? "all" : item.value)
                : undefined
            }
          />
        ))}
      </Card>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Select
              value={idStatus}
              onChange={(event) => setIdStatus(event.target.value)}
              aria-label="Filter guests by identity status"
              className="w-44"
            >
              <option value="all">All guests</option>
              <option value="verified">ID on file</option>
              <option value="pending">ID pending</option>
            </Select>
            <Badge tone="neutral">{list.totalItems} shown</Badge>
          </div>
          <SearchInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search guests…"
            aria-label="Search guests"
            className="w-full sm:w-64"
          />
        </div>
        {list.error ? (
          <ListErrorState
            title="Could not load guests"
            error={list.error}
            fallbackDescription="Something went wrong while fetching guests."
            onRetry={() => void list.refetch()}
          />
        ) : list.totalItems ? (
          <>
            <Table>
              <Thead>
                <tr>
                  <Th>Guest</Th>
                  <Th>Contact</Th>
                  <Th>Location</Th>
                  <Th>Identity</Th>
                  <Th>Stays</Th>
                  <Th>Last stay</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </Thead>
              <Tbody>
                {list.items.map((entry) => (
                  <Tr key={entry.guest.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={entry.guest.fullName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-ink">
                            {entry.guest.fullName}
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {entry.guest.tags.slice(0, 2).map((tag) => (
                              <span
                                key={tag}
                                className="text-[10px] text-muted"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <p className="text-[12px] text-ink">
                        {entry.guest.email}
                      </p>
                      <p className="text-[11px] text-muted">
                        {entry.guest.phone}
                      </p>
                    </Td>
                    <Td className="text-[12px] text-muted">
                      {entry.guest.city}, {entry.guest.country}
                    </Td>
                    <Td>
                      <Badge tone={entry.idOnFile ? "success" : "warning"}>
                        {entry.idOnFile ? "On file" : "Pending"}
                      </Badge>
                    </Td>
                    <Td>
                      <p className="text-[13px] font-medium text-ink">
                        {entry.reservationCount ?? entry.reservations.length}
                      </p>
                      <p className="text-[10px] text-muted">
                        {entry.activeCount} active
                      </p>
                    </Td>
                    <Td className="text-[12px] text-muted">
                      {entry.lastStay ? formatDate(entry.lastStay) : "—"}
                    </Td>
                    <Td className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setProfileId(entry.guest.id)}
                      >
                        <Pencil className="size-3.5" aria-hidden />
                        Profile
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
            <Pagination
              page={list.page}
              totalPages={list.totalPages}
              totalItems={list.totalItems}
              pageSize={list.pageSize}
              rangeStart={list.rangeStart}
              rangeEnd={list.rangeEnd}
              onPageChange={list.setPage}
              onPageSizeChange={list.setPageSize}
              label="Guest pagination"
            />
          </>
        ) : (
          <DataEmptyState
            hasFilters={Boolean(query.trim()) || idStatus !== "all"}
            onResetFilters={() => {
              setQuery("");
              setIdStatus("all");
            }}
            emptyTitle="No guests yet"
            emptyDescription="Guest profiles will appear here after their first booking."
            filteredIcon={<Search className="size-4" aria-hidden />}
            filteredTitle="No guests found"
            filteredDescription="Adjust the identity filter, search term, or property scope."
          />
        )}
      </Card>

      {profileEntry ? (
        <GuestProfileDrawer
          key={profileEntry.guest.id}
          entry={profileEntry}
          onClose={() => setProfileId(null)}
        />
      ) : null}
    </div>
  );
}
