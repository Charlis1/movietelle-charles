"use client";

import { PageHeader } from "@/components/layout/page-header";
import { PaymentCreateDialog } from "@/components/payments/payment-create-dialog";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu } from "@/components/ui/dropdown";
import {
  DataEmptyState,
  EmptyState,
  ListErrorState,
} from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton, TableRowsSkeleton } from "@/components/ui/skeleton";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { usePaymentsList } from "@/hooks/use-admin-lists";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";

import { userFacingError } from "@/lib/api-error";
import { cn } from "@/lib/cn";
import { useQueryClient } from "@tanstack/react-query";
import { formatDateTime, manilaDateOf } from "@/lib/dates";
import { formatCurrency, humanize, formatNumber } from "@/lib/format";
import {
  buildPaymentLedger,
  type PaymentLedgerEntry,
} from "@/controllers/app-data-queries";
import type { Payment } from "@/controllers/domain-types";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Receipt, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const paymentSchema = z
  .object({
    reference: z.string().trim().min(3, "Enter a payment reference."),
    amount: z
      .number({ error: "Enter a payment amount." })
      .min(0, "Amount cannot be negative."),
    method: z.enum(["GCash", "QR Ph"]),
    status: z.enum(["paid", "partial", "pending", "overdue", "refunded"]),
    paidAt: z.string().min(10, "Choose a payment date."),
    refundedAmount: z
      .number({ error: "Enter a refund amount." })
      .min(0, "Refund cannot be negative."),
  })
  .superRefine((values, context) => {
    if (values.refundedAmount > values.amount) {
      context.addIssue({
        code: "custom",
        path: ["refundedAmount"],
        message: "Refund cannot exceed the payment amount.",
      });
    }
  });

type PaymentFormValues = z.infer<typeof paymentSchema>;

function valuesFromPayment(payment: Payment): PaymentFormValues {
  return {
    reference: payment.reference,
    amount: payment.amount,
    method: payment.method,
    status: payment.status,
    paidAt: manilaDateOf(payment.paidAt),
    refundedAmount: payment.refundedAmount,
  };
}

function PaymentEditDialog({
  entry,
  onClose,
}: {
  entry: PaymentLedgerEntry;
  onClose: () => void;
}) {
  const { updatePayment } = useAppData();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    mode: "onBlur",
    defaultValues: valuesFromPayment(entry.payment),
  });

  useEffect(() => {
    reset(valuesFromPayment(entry.payment));
  }, [entry.payment, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const originalDate = manilaDateOf(entry.payment.paidAt);
      const resolvedPaidAt =
        values.paidAt === originalDate && entry.payment.paidAt
          ? entry.payment.paidAt
          : `${values.paidAt}T11:00:00.000Z`;
      await updatePayment(entry.payment.id, {
        reference: values.reference,
        amount: values.amount,
        method: values.method,
        status: values.status,
        paidAt: resolvedPaidAt,
        refundedAmount: values.refundedAmount,
      });
      await queryClient.invalidateQueries({
        queryKey: ["admin-list", "payments"],
      });
      toast.success("Payment updated", {
        description: `${values.reference} now shows ${values.status}.`,
      });
      onClose();
    } catch (error) {
      toast.error("Could not save payment", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Edit payment"
      titleClassName="font-heading text-xl font-normal"
      headerMeta={
        <span className="text-[11px] text-muted">
          Required fields marked with <span className="text-danger">*</span>
        </span>
      }
      description={`${entry.code} · ${entry.guest?.fullName ?? "Guest"}`}
      size="lg"
      bodyClassName="overflow-y-auto p-0"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => reset(valuesFromPayment(entry.payment))}
            disabled={!isDirty}
          >
            Reset
          </Button>
          <Button
            type="submit"
            form="payment-edit-form"
            size="sm"
            loading={isSubmitting}
            disabled={!isDirty}
          >
            Save payment
          </Button>
        </>
      }
    >
      <form
        id="payment-edit-form"
        onSubmit={onSubmit}
        noValidate
        className="divide-y divide-line"
      >
        <section className="space-y-4 px-5 py-5 sm:px-6">
          <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Payment record
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Reference"
              htmlFor="payment-reference"
              required
              error={errors.reference?.message}
            >
              <Input
                id="payment-reference"
                className="font-mono"
                invalid={Boolean(errors.reference)}
                {...register("reference")}
              />
            </Field>
            <Field label="Booking" htmlFor="payment-booking">
              <Input
                id="payment-booking"
                value={entry.code}
                className="font-mono"
                disabled
                readOnly
              />
            </Field>
            <Field
              label="Method"
              htmlFor="payment-method"
              required
              error={errors.method?.message}
            >
              <Select
                id="payment-method"
                invalid={Boolean(errors.method)}
                {...register("method")}
              >
                <option value="GCash">GCash</option>
                <option value="QR Ph">QR Ph</option>
              </Select>
            </Field>
            <Field
              label="Payment date"
              htmlFor="payment-date"
              required
              error={errors.paidAt?.message}
              hint="Date the payment was received"
            >
              <Input
                id="payment-date"
                type="date"
                invalid={Boolean(errors.paidAt)}
                {...register("paidAt")}
              />
            </Field>
          </div>
        </section>

        <section className="space-y-4 px-5 py-5 sm:px-6">
          <h3 className="font-brand text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
            Amounts &amp; settlement
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Amount"
              htmlFor="payment-amount"
              required
              error={errors.amount?.message}
            >
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted">
                  ₱
                </span>
                <Input
                  id="payment-amount"
                  type="number"
                  min={0}
                  step={0.01}
                  className="pl-7 tabular-nums"
                  invalid={Boolean(errors.amount)}
                  {...register("amount", { valueAsNumber: true })}
                />
              </div>
            </Field>
            <Field
              label="Refunded amount"
              htmlFor="payment-refunded"
              error={errors.refundedAmount?.message}
              hint="Set to zero unless the payment was refunded"
            >
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted">
                  ₱
                </span>
                <Input
                  id="payment-refunded"
                  type="number"
                  min={0}
                  step={0.01}
                  className="pl-7 tabular-nums"
                  invalid={Boolean(errors.refundedAmount)}
                  {...register("refundedAmount", {
                    setValueAs: (value: unknown) =>
                      value === "" || value === null || value === undefined
                        ? 0
                        : Number(value),
                  })}
                />
              </div>
            </Field>
            <Field
              label="Status"
              htmlFor="payment-status"
              required
              error={errors.status?.message}
              className="sm:col-span-2"
            >
              <Select
                id="payment-status"
                invalid={Boolean(errors.status)}
                {...register("status")}
              >
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="pending">Pending</option>
                <option value="overdue">Overdue</option>
                <option value="refunded">Refunded</option>
              </Select>
            </Field>
          </div>
          <p className="rounded-control border border-line bg-canvas/50 px-3 py-2.5 text-xs leading-5 text-muted">
            Saving a payment recalculates the linked reservation balance in the
            workspace database.
          </p>
        </section>
      </form>
    </Dialog>
  );
}

export function PaymentsView() {
  const { data, ready, updatePayment } = useAppData();
  const {
    isStaffOnly,
    isAdminOrOwner,
    isLoading: roleLoading,
  } = useActiveOrganizationRole();
  const { selectedPropertyId } = usePropertyFilter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [method, setMethod] = useState("all");
  const [recordOpen, setRecordOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<{
    id: string;
    reference: string;
    amount: number;
  } | null>(null);
  const [refunding, setRefunding] = useState(false);

  const list = usePaymentsList({
    enabled: ready && !roleLoading && isAdminOrOwner,
    query,
    status,
    method,
    selectedPropertyId,
  });

  const scopedReservationIds = useMemo(
    () =>
      new Set(
        data.reservations
          .filter(
            (reservation) =>
              selectedPropertyId === "all" ||
              reservation.propertyId === selectedPropertyId,
          )
          .map((item) => item.id),
      ),
    [data.reservations, selectedPropertyId],
  );

  const scopedTransactions = useMemo(
    () =>
      selectedPropertyId === "all"
        ? data.paymentTransactions
        : data.paymentTransactions.filter(
            (transaction) =>
              transaction.reservationId !== null &&
              scopedReservationIds.has(transaction.reservationId),
          ),
    [data.paymentTransactions, scopedReservationIds, selectedPropertyId],
  );

  const summary = useMemo(() => {
    const activeReservations = data.reservations.filter(
      (reservation) =>
        scopedReservationIds.has(reservation.id) &&
        !["cancelled", "expired"].includes(reservation.operationalStatus),
    );
    const payments = data.payments.filter((payment) =>
      scopedReservationIds.has(payment.reservationId),
    );
    return {
      collected: payments
        .filter(
          (payment) =>
            payment.status === "paid" || payment.status === "partial",
        )
        .reduce(
          (total, payment) =>
            total + Math.max(0, payment.amount - payment.refundedAmount),
          0,
        ),
      outstanding: activeReservations.reduce(
        (total, reservation) => total + reservation.balance,
        0,
      ),
      partialCount: payments.filter((payment) => payment.status === "partial")
        .length,
      refunded: payments.reduce(
        (total, payment) => total + Math.max(0, payment.refundedAmount),
        0,
      ),
    };
  }, [data, scopedReservationIds]);

  const editingEntry = useMemo(() => {
    if (!editingId) {
      return undefined;
    }
    const fromSnapshot = buildPaymentLedger(data, { propertyId: "all" }).find(
      (entry) => entry.payment.id === editingId,
    );
    if (fromSnapshot) {
      return fromSnapshot;
    }
    const fromList = list.items.find((item) => item.payment.id === editingId);
    if (!fromList) {
      return undefined;
    }
    return {
      payment: fromList.payment,
      reservation: fromList.reservation ?? undefined,
      guest: fromList.guest ?? undefined,
      property: fromList.property ?? undefined,
      code: fromList.reservation?.code ?? fromList.payment.reservationId,
    };
  }, [data, editingId, list.items]);

  const isLoading = !ready || roleLoading;

  if (!roleLoading && isStaffOnly) {
    return (
      <div className="flex flex-1 flex-col bg-canvas">
        <PageHeader variant="full-bleed" eyebrow="Portfolio" title="Payments" />
        <div className="border-b border-line bg-surface px-6 py-12 sm:px-7">
          <EmptyState
            icon={<Receipt className="size-4" aria-hidden />}
            title="Admin access required"
            description="The payment ledger and refund controls are restricted to workspace admins and owners."
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex flex-1 flex-col bg-canvas"
      aria-busy={isLoading || undefined}
      aria-label={isLoading ? "Loading payments" : undefined}
    >
      <PageHeader
        variant="full-bleed"
        eyebrow="Portfolio"
        title="Payments"
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => setRecordOpen(true)}
            disabled={!data.reservations.length}
            className="text-xs"
          >
            <Plus className="size-3.5" aria-hidden />
            Record payment
          </Button>
        }
      />
      {recordOpen ? (
        <PaymentCreateDialog
          open={recordOpen}
          onClose={() => setRecordOpen(false)}
        />
      ) : null}

      <section
        aria-label="Payment summary metrics"
        className="grid grid-cols-2 divide-y divide-line border-b border-line bg-surface lg:grid-cols-4 lg:divide-x lg:divide-y-0"
      >
        {(
          [
            {
              key: "paid",
              label: "Collected",
              value: formatCurrency(summary.collected),
              isZero: summary.collected === 0,
              filterable: true,
            },
            {
              key: "outstanding",
              label: "Outstanding",
              value: formatCurrency(summary.outstanding),
              isZero: summary.outstanding === 0,
              filterable: false,
            },
            {
              key: "partial",
              label: "Partial payments",
              value: formatNumber(summary.partialCount),
              isZero: summary.partialCount === 0,
              filterable: true,
            },
            {
              key: "refunded",
              label: "Refunded",
              value: formatCurrency(summary.refunded),
              isZero: summary.refunded === 0,
              filterable: true,
            },
          ] as const
        ).map((item) => {
          const selected = item.filterable && status === item.key;
          const cellClass = cn(
            "px-6 py-4 text-left transition-colors sm:px-7",
            item.filterable && "cursor-pointer hover:bg-canvas/60",
            selected && "bg-canvas/70",
          );
          const content = (
            <>
              <p
                className={cn(
                  "font-heading text-2xl leading-tight font-normal tabular-nums",
                  !isLoading && item.isZero ? "text-muted" : "text-ink",
                )}
              >
                <Skeleton loading={isLoading}>
                  {isLoading ? "₱124,500" : item.value}
                </Skeleton>
              </p>
              <p className="mt-1 text-xs text-muted">{item.label}</p>
            </>
          );

          return item.filterable ? (
            <button
              key={item.key}
              type="button"
              aria-pressed={selected}
              onClick={() => setStatus(status === item.key ? "all" : item.key)}
              className={cellClass}
            >
              {content}
            </button>
          ) : (
            <div key={item.key} className={cellClass}>
              {content}
            </div>
          );
        })}
      </section>

      <section
        aria-label="Filter and search payments"
        className="flex flex-col justify-between gap-2 border-b border-line bg-surface px-6 py-2.5 sm:px-7 lg:flex-row lg:items-center"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter payments by status"
            className="h-8 w-full text-xs sm:w-40"
          >
            <option value="all">All statuses</option>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="pending">Pending</option>
            <option value="overdue">Overdue</option>
            <option value="refunded">Refunded</option>
          </Select>
          <Select
            value={method}
            onChange={(event) => setMethod(event.target.value)}
            aria-label="Filter payments by method"
            className="h-8 w-full text-xs sm:w-40"
          >
            <option value="all">All methods</option>
            <option value="GCash">GCash</option>
            <option value="QR Ph">QR Ph</option>
          </Select>
        </div>
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search payments…"
          aria-label="Search payments"
          className="w-full lg:w-72"
          inputClassName="h-8 pl-8 text-base sm:text-xs"
        />
      </section>

      {list.error ? (
        <div className="border-b border-line bg-surface px-6 py-8 sm:px-7">
          <ListErrorState
            title="Could not load payments"
            error={list.error}
            fallbackDescription="Something went wrong while fetching payments."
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
                <Th>Reference</Th>
                <Th>Guest</Th>
                <Th>Booking</Th>
                <Th>Method</Th>
                <Th className="text-right">Amount</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </Thead>
            <Tbody>
              {list.items.map((entry) => {
                const quickActions: Array<{
                  label: string;
                  patch: Partial<Payment>;
                  disabled: boolean;
                }> = [
                  {
                    label: "Mark paid",
                    patch: {
                      status: "paid",
                      refundedAmount: 0,
                      amount:
                        entry.reservation?.totalAmount ?? entry.payment.amount,
                    },
                    disabled: entry.payment.status === "paid",
                  },
                  {
                    label: "Mark partial",
                    patch: { status: "partial" },
                    disabled: entry.payment.status === "partial",
                  },
                  {
                    label: "Record refund",
                    patch: {
                      status: "refunded",
                      refundedAmount: entry.payment.amount,
                    },
                    disabled:
                      entry.payment.status === "refunded" ||
                      entry.payment.amount === 0,
                  },
                  {
                    label: "Mark overdue",
                    patch: { status: "overdue" },
                    disabled: entry.payment.status === "overdue",
                  },
                ];

                const reference = entry.payment.reference?.trim() ?? "";
                const guestName = entry.guest?.fullName?.trim() ?? "";
                const guestEmail = entry.guest?.email?.trim() ?? "";
                const bookingCode = entry.code?.trim() ?? "";
                const propertyName = entry.property?.name?.trim() ?? "";
                const hasAmount =
                  typeof entry.payment.amount === "number" &&
                  Number.isFinite(entry.payment.amount);
                const balance = entry.reservation?.balance;
                const hasBalance =
                  typeof balance === "number" && Number.isFinite(balance);

                return (
                  <Tr key={entry.payment.id}>
                    <Td>
                      <p
                        title={reference || undefined}
                        className="max-w-[220px] truncate font-mono text-xs font-medium text-ink tabular-nums"
                      >
                        {reference || "—"}
                      </p>
                      <p className="mt-0.5 text-[11px] whitespace-nowrap text-muted tabular-nums">
                        {entry.payment.paidAt
                          ? formatDateTime(entry.payment.paidAt)
                          : "—"}
                      </p>
                    </Td>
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
                            className="max-w-[240px] truncate text-[13px] font-medium text-ink"
                          >
                            {guestName || "Unlinked guest"}
                          </p>
                          <p
                            title={guestEmail || undefined}
                            className="max-w-[240px] truncate text-[11px] text-muted"
                          >
                            {guestEmail || "—"}
                          </p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <p className="font-mono text-xs font-medium whitespace-nowrap text-ink tabular-nums">
                        {bookingCode || "—"}
                      </p>
                      <p
                        title={propertyName || undefined}
                        className="mt-0.5 max-w-[240px] truncate text-[11px] text-muted"
                      >
                        {propertyName || "—"}
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap text-[13px] text-muted">
                      {entry.payment.method?.trim() || "—"}
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      <p className="text-[13px] font-medium text-ink tabular-nums">
                        {hasAmount ? formatCurrency(entry.payment.amount) : "—"}
                      </p>
                      <p
                        className={cn(
                          "mt-0.5 text-[11px] tabular-nums",
                          hasBalance && balance > 0
                            ? "text-warning"
                            : "text-muted",
                        )}
                      >
                        {hasBalance
                          ? `${formatCurrency(balance)} balance`
                          : "—"}
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <StatusBadge
                        status={entry.payment.status}
                        variant="flat"
                      />
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => setEditingId(entry.payment.id)}
                          className="cursor-pointer text-xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
                        >
                          Edit
                        </button>
                        <DropdownMenu
                          label="Update"
                          size="sm"
                          variant="ghost"
                          triggerClassName="h-7 rounded-control px-1.5 text-xs font-medium text-muted hover:bg-canvas hover:text-ink"
                          items={quickActions.map((action) => ({
                            label: action.label,
                            disabled: action.disabled,
                            onSelect: () => {
                              if (action.patch.status === "refunded") {
                                setRefundTarget({
                                  id: entry.payment.id,
                                  reference: entry.payment.reference,
                                  amount: entry.payment.amount,
                                });
                                return;
                              }
                              void updatePayment(entry.payment.id, action.patch)
                                .then(async () => {
                                  await queryClient.invalidateQueries({
                                    queryKey: ["admin-list", "payments"],
                                  });
                                  toast.success(
                                    `${entry.payment.reference} ${action.label.toLowerCase()}`,
                                  );
                                })
                                .catch((error) => {
                                  toast.error("Could not update payment", {
                                    description: userFacingError(
                                      error,
                                      "Try again shortly.",
                                    ),
                                  });
                                });
                            },
                          }))}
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
            page={list.page}
            totalPages={list.totalPages}
            totalItems={list.totalItems}
            pageSize={list.pageSize}
            rangeStart={list.rangeStart}
            rangeEnd={list.rangeEnd}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            label="Payment pagination"
          />
        </>
      ) : (
        <div className="border-b border-line bg-surface px-6 py-10 sm:px-7">
          <DataEmptyState
            hasFilters={
              Boolean(query.trim()) || status !== "all" || method !== "all"
            }
            onResetFilters={() => {
              setQuery("");
              setStatus("all");
              setMethod("all");
            }}
            emptyIcon={<Receipt className="size-4" aria-hidden />}
            emptyTitle="No payments yet"
            emptyDescription="Recorded booking payments and balances will appear here."
            filteredIcon={<Search className="size-4" aria-hidden />}
            filteredTitle="No payments found"
            filteredDescription="Adjust the status, method, search term, or property scope."
          />
        </div>
      )}

      <section
        aria-labelledby="payment-transactions-heading"
        className="mt-6 border-y border-line bg-surface"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-6 py-3.5 sm:px-7">
          <div>
            <h2
              id="payment-transactions-heading"
              className="font-heading text-lg font-normal text-ink"
            >
              Payment transactions
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Immutable charge and refund records created by bookings and staff
              refunds.
            </p>
          </div>
          <span className="text-xs whitespace-nowrap text-muted tabular-nums">
            {formatNumber(scopedTransactions.length)} records
          </span>
        </div>
        {scopedTransactions.length ? (
          <ul className="divide-y divide-line">
            {scopedTransactions
              .toSorted((first, second) =>
                second.createdAt.localeCompare(first.createdAt),
              )
              .slice(0, 6)
              .map((transaction) => {
                const reservation = data.reservations.find(
                  (item) => item.id === transaction.reservationId,
                );
                const meta = [transaction.method, transaction.reference]
                  .map((value) => value?.trim())
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li
                    key={transaction.id}
                    className="flex flex-wrap items-center gap-3 px-6 py-3 text-xs sm:px-7"
                  >
                    <Badge
                      variant="flat"
                      tone={transaction.kind === "refund" ? "warning" : "info"}
                    >
                      {transaction.kind === "refund" ? "Refund" : "Charge"}
                    </Badge>
                    <span className="font-medium text-ink tabular-nums">
                      {formatCurrency(transaction.amount)}
                    </span>
                    <span className="text-muted">{meta || "—"}</span>
                    {reservation?.code ? (
                      <span className="font-mono text-[11px] text-muted tabular-nums">
                        {reservation.code}
                      </span>
                    ) : null}
                    <span className="text-muted">
                      {humanize(transaction.state)}
                    </span>
                    <span className="ml-auto text-[11px] text-muted tabular-nums">
                      {formatDateTime(transaction.createdAt)}
                    </span>
                  </li>
                );
              })}
          </ul>
        ) : (
          <div className="px-6 py-8 sm:px-7">
            <EmptyState
              icon={<Receipt className="size-4" aria-hidden />}
              title="No transactions yet"
              description="Successful public bookings and recorded refunds will appear here."
            />
          </div>
        )}
      </section>

      {editingEntry ? (
        <PaymentEditDialog
          key={editingEntry.payment.id}
          entry={editingEntry}
          onClose={() => setEditingId(null)}
        />
      ) : null}

      <ConfirmationDialog
        open={Boolean(refundTarget)}
        onClose={() => {
          if (!refunding) setRefundTarget(null);
        }}
        onConfirm={() => {
          if (!refundTarget) return;
          const target = refundTarget;
          setRefunding(true);
          void updatePayment(target.id, {
            status: "refunded",
            refundedAmount: target.amount,
          })
            .then(async () => {
              await queryClient.invalidateQueries({
                queryKey: ["admin-list", "payments"],
              });
              toast.success(`${target.reference} marked refunded`);
              setRefundTarget(null);
            })
            .catch((error) => {
              toast.error("Could not record refund", {
                description: userFacingError(error, "Try again shortly."),
              });
            })
            .finally(() => {
              setRefunding(false);
            });
        }}
        title="Record full refund?"
        description={
          refundTarget
            ? `This will mark ${refundTarget.reference} (${formatCurrency(refundTarget.amount)}) as fully refunded.`
            : ""
        }
        confirmLabel="Record refund"
        tone="danger"
        loading={refunding}
      />
    </div>
  );
}
