"use client";

import { FilterToolbar } from "@/components/admin/filter-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { DataEmptyState, ListErrorState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, SearchInput } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton, TableRowsSkeleton } from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useGuestsList } from "@/hooks/use-admin-lists";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";

import { userFacingError } from "@/lib/api-error";
import { useQueryClient } from "@tanstack/react-query";
import { formatDate, formatShortDate } from "@/lib/dates";
import { formatCurrency, formatNumber } from "@/lib/format";
import {
  isStrictEmail,
  isStrictInternationalPhone,
  isStrictPersonName,
} from "@/lib/phone";
import {
  buildGuestDirectory,
  type GuestDirectoryEntry,
} from "@/controllers/app-data-queries";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  BadgeCheck,
  ChevronRight,
  Mail,
  MapPin,
  Phone,
  Search,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const guestTabs = [
  { value: "all", label: "All" },
  { value: "verified", label: "ID on file" },
  { value: "pending", label: "ID pending" },
];

const guestSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the guest's full name.")
    .refine(isStrictPersonName, "Enter a valid name using letters only."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine(
      isStrictEmail,
      "Enter a valid email address (e.g. name@domain.com).",
    ),
  phone: z
    .string()
    .trim()
    .refine(
      isStrictInternationalPhone,
      "Use country code + digits (e.g. +63 917 555 0101 or +1 415 555 0199).",
    ),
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
  const { isAdminOrOwner } = useActiveOrganizationRole();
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
    if (!isAdminOrOwner) {
      return;
    }
    try {
      const idType = values.idType || null;
      const idNumber = values.idNumber || null;
      const idSubmittedAt =
        idType && idNumber
          ? (entry.guest.idSubmittedAt ?? new Date().toISOString())
          : null;
      await updateGuest({
        ...entry.guest,
        fullName: values.fullName,
        email: values.email,
        phone: values.phone,
        address: values.address,
        city: values.city,
        country: values.country,
        idType,
        idNumber,
        idSubmittedAt,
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
      title={entry.guest.fullName}
      titleClassName="font-heading text-xl font-normal"
      titleBadge={
        entry.idOnFile ? (
          <Badge variant="flat" tone="success">
            <BadgeCheck className="size-3" aria-hidden />
            ID on file
          </Badge>
        ) : (
          <Badge variant="flat" tone="warning">
            ID pending
          </Badge>
        )
      }
      description={entry.guest.email}
      footerClassName="justify-between"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
          {isAdminOrOwner ? (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => reset(valuesFromGuest(entry))}
                disabled={!isDirty}
              >
                Reset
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
            </div>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <Avatar name={entry.guest.fullName} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1.5">
              {entry.guest.tags.length ? (
                entry.guest.tags.map((tag) => (
                  <Badge key={tag} variant="flat" tone="primary">
                    {tag}
                  </Badge>
                ))
              ) : (
                <Badge variant="flat" tone="neutral">
                  No tags
                </Badge>
              )}
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-3 divide-x divide-line rounded-control border border-line bg-canvas/50">
          <div className="min-w-0 px-3 py-3">
            <dd className="font-heading text-2xl font-normal leading-none tabular-nums text-ink">
              {entry.reservations.length}
            </dd>
            <dt className="mt-1.5 font-brand text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">
              Stays
            </dt>
          </div>
          <div className="min-w-0 px-3 py-3">
            <dd className="font-heading text-2xl font-normal leading-none tabular-nums text-ink">
              {entry.completedCount}
            </dd>
            <dt className="mt-1.5 font-brand text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">
              Completed
            </dt>
          </div>
          <div className="min-w-0 px-3 py-3">
            <dd className="truncate font-heading text-2xl font-normal leading-none tabular-nums text-ink">
              {formatCurrency(entry.totalSpend)}
            </dd>
            <dt className="mt-1.5 font-brand text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">
              Paid total
            </dt>
          </div>
        </dl>

        <div className="space-y-2 border-t border-line pt-4 text-xs text-muted">
          <p className="flex min-w-0 items-start gap-2">
            <Mail className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 break-all text-ink">
              {entry.guest.email}
            </span>
          </p>
          <p className="flex min-w-0 items-start gap-2">
            <Phone className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 break-words text-ink">
              {entry.guest.phone}
            </span>
          </p>
          <p className="flex min-w-0 items-start gap-2">
            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 break-words text-ink">
              {entry.guest.address}, {entry.guest.city}, {entry.guest.country}
            </span>
          </p>
        </div>

        <div className="border-t border-line pt-4">
          <p className="mb-2.5 font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Booking history
          </p>
          {entry.reservations.length ? (
            <div className="divide-y divide-line rounded-control border border-line bg-surface">
              {entry.reservations.slice(0, 5).map((reservation) => {
                const property = data.properties.find(
                  (item) => item.id === reservation.propertyId,
                );
                return (
                  <div
                    key={reservation.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-medium text-ink">
                        {reservation.code}
                      </p>
                      <p className="truncate text-[11px] text-muted">
                        {property?.name ?? "Property"} ·{" "}
                        {formatShortDate(reservation.checkIn)} –{" "}
                        {formatShortDate(reservation.checkOut)}
                      </p>
                    </div>
                    <StatusBadge
                      status={reservation.operationalStatus}
                      variant="flat"
                    />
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
            {isAdminOrOwner
              ? "ID fields are profile metadata only. Uploaded documents remain in the registration workflow and are never rendered in this panel."
              : "View-only access. Only organization admins and owners can edit guest contact details."}
          </p>
          <form
            id="guest-profile-form"
            onSubmit={onSubmit}
            noValidate
            className="mt-4 flex flex-col gap-4"
          >
            <fieldset
              disabled={!isAdminOrOwner}
              className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0"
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
            </fieldset>
          </form>
        </div>
      </div>
    </Drawer>
  );
}

export function GuestsView({ initialGuestId }: { initialGuestId?: string }) {
  const { data, ready } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const [query, setQuery] = useState("");
  const [idStatus, setIdStatus] = useState("all");
  const [profileId, setProfileId] = useState<string | null>(
    initialGuestId ?? null,
  );

  const list = useGuestsList({
    enabled: ready,
    query,
    idStatus,
    selectedPropertyId,
  });

  const scoped = useMemo(
    () => buildGuestDirectory(data, { propertyId: selectedPropertyId }),
    [data, selectedPropertyId],
  );

  const activeStays = useMemo(
    () => scoped.reduce((total, entry) => total + entry.activeCount, 0),
    [scoped],
  );

  const isLoading = !ready;

  const profileEntry =
    scoped.find((entry) => entry.guest.id === profileId) ??
    list.items.find((entry) => entry.guest.id === profileId);

  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy={isLoading || undefined}
      aria-label={isLoading ? "Loading guests" : undefined}
    >
      <PageHeader
        variant="full-bleed"
        eyebrow="Portfolio"
        title="Guests"
        actions={
          <p className="text-xs whitespace-nowrap text-muted tabular-nums">
            <Skeleton loading={isLoading}>
              {isLoading ? "12" : formatNumber(activeStays)}
            </Skeleton>{" "}
            active stays
          </p>
        }
      />

      <FilterToolbar
        tabListLabel="Guest identity filters"
        value={idStatus}
        onChange={setIdStatus}
        tabs={guestTabs}
      >
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search guests…"
          aria-label="Search guests"
          className="w-full lg:w-72"
          inputClassName="h-8 pl-8 text-base sm:text-xs"
        />
      </FilterToolbar>

      {list.error ? (
        <div className="border-b border-line bg-surface px-6 py-8 sm:px-7">
          <ListErrorState
            title="Could not load guests"
            error={list.error}
            fallbackDescription="Something went wrong while fetching guests."
            onRetry={() => void list.refetch()}
          />
        </div>
      ) : isLoading || list.isPending ? (
        <TableRowsSkeleton />
      ) : list.totalItems ? (
        <>
          <Table variant="full-bleed">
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
              {list.items.map((entry) => {
                const guestName = entry.guest?.fullName?.trim() ?? "";
                const guestTags = (entry.guest?.tags ?? [])
                  .slice(0, 2)
                  .map((tag) => tag.trim())
                  .filter(Boolean)
                  .join(" · ");
                const guestEmail = entry.guest?.email?.trim() ?? "";
                const guestPhone = entry.guest?.phone?.trim() ?? "";
                const location = [entry.guest?.city, entry.guest?.country]
                  .map((value) => value?.trim())
                  .filter((value): value is string => Boolean(value))
                  .join(", ");
                const stayCount =
                  entry.reservationCount ?? entry.reservations.length;

                return (
                  <Tr key={entry.guest.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={guestName || "Guest"}
                          size="sm"
                          className="shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            title={guestName || undefined}
                            className="max-w-[260px] truncate text-[13px] font-medium text-ink"
                          >
                            {guestName || "—"}
                          </p>
                          {guestTags ? (
                            <p
                              title={guestTags}
                              className="max-w-[260px] truncate text-[11px] text-muted"
                            >
                              {guestTags}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <p
                        title={guestEmail || undefined}
                        className="max-w-[240px] truncate text-[13px] text-ink"
                      >
                        {guestEmail || "—"}
                      </p>
                      <p
                        title={guestPhone || undefined}
                        className="mt-0.5 max-w-[240px] truncate text-[11px] text-muted tabular-nums"
                      >
                        {guestPhone || "—"}
                      </p>
                    </Td>
                    <Td>
                      <p
                        title={location || undefined}
                        className="max-w-[240px] truncate text-[13px] text-muted"
                      >
                        {location || "—"}
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <Badge
                        variant="flat"
                        tone={entry.idOnFile ? "success" : "warning"}
                      >
                        {entry.idOnFile ? "On file" : "Pending"}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <p className="text-[13px] font-medium text-ink tabular-nums">
                        {formatNumber(stayCount)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                        {formatNumber(entry.activeCount)} active
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap text-[13px] text-muted tabular-nums">
                      {entry.lastStay ? formatDate(entry.lastStay) : "—"}
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setProfileId(entry.guest.id)}
                        className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
                      >
                        Inspect
                        <ChevronRight className="size-3.5" aria-hidden />
                      </button>
                    </Td>
                  </Tr>
                );
              })}
            </Tbody>
          </Table>
          <Pagination
            variant="full-bleed"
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
        <div className="border-b border-line bg-surface px-6 py-10 sm:px-7">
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
        </div>
      )}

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
