"use client";

import { PageHeader } from "@/components/layout/page-header";
import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { PageSkeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useHostDeskHref } from "@/hooks/use-host-desk-href";
import { useActiveOrganizationSlug } from "@/services/http/organization-headers";
import { useServerList } from "@/hooks/use-server-list";
import { userFacingError } from "@/lib/api-error";
import { useQueryClient } from "@tanstack/react-query";
import { formatDateTime, manilaDateOf } from "@/lib/dates";
import { formatCurrency, humanize } from "@/lib/format";
import { fetchPaymentsList } from "@/services/http/admin-lists-api";
import {
  buildPaymentLedger,
  type PaymentLedgerEntry,
} from "@/services/selectors";
import type { Payment } from "@/types/domain";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CircleDollarSign,
  CreditCard,
  Pencil,
  Receipt,
  RotateCcw,
  Search,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const paymentSchema = z
  .object({
    reference: z.string().trim().min(3, "Enter a payment reference."),
    amount: z
      .number({ error: "Enter a payment amount." })
      .min(0, "Amount cannot be negative."),
    method: z.enum(["GCash", "Maya", "Bank transfer", "Card", "Cash"]),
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
      await updatePayment(entry.payment.id, {
        reference: values.reference,
        amount: values.amount,
        method: values.method,
        status: values.status,
        paidAt: `${values.paidAt}T11:00:00.000Z`,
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
      description={`${entry.code} · ${entry.guest?.fullName ?? "Guest"}`}
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => reset(valuesFromPayment(entry.payment))}
            disabled={!isDirty}
          >
            Reset form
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
        className="flex flex-col gap-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Reference"
            htmlFor="payment-reference"
            required
            error={errors.reference?.message}
          >
            <Input
              id="payment-reference"
              invalid={Boolean(errors.reference)}
              {...register("reference")}
            />
          </Field>
          <Field label="Booking" htmlFor="payment-booking">
            <Input id="payment-booking" value={entry.code} disabled readOnly />
          </Field>
          <Field
            label="Amount (PHP)"
            htmlFor="payment-amount"
            required
            error={errors.amount?.message}
          >
            <Input
              id="payment-amount"
              type="number"
              min={0}
              step={0.01}
              invalid={Boolean(errors.amount)}
              {...register("amount", { valueAsNumber: true })}
            />
          </Field>
          <Field
            label="Refunded amount"
            htmlFor="payment-refunded"
            error={errors.refundedAmount?.message}
            hint="Set to zero unless the payment was refunded"
          >
            <Input
              id="payment-refunded"
              type="number"
              min={0}
              step={0.01}
              invalid={Boolean(errors.refundedAmount)}
              {...register("refundedAmount", { valueAsNumber: true })}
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
              <option value="Maya">Maya</option>
              <option value="Bank transfer">Bank transfer</option>
              <option value="Card">Card</option>
              <option value="Cash">Cash</option>
            </Select>
          </Field>
          <Field
            label="Status"
            htmlFor="payment-status"
            required
            error={errors.status?.message}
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
        <p className="rounded-control bg-canvas px-3 py-2.5 text-xs leading-5 text-muted">
          Saving a payment recalculates the linked reservation balance in the
          workspace database.
        </p>
      </form>
    </Dialog>
  );
}

export function PaymentsView() {
  const deskHref = useHostDeskHref();
  const { data, ready, updatePayment } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [method, setMethod] = useState("all");
  const [editingId, setEditingId] = useState<string | null>(null);

  const activeHostSlug = useActiveOrganizationSlug();
  const listResetKey = `${activeHostSlug}|${query}|${status}|${method}|${selectedPropertyId}`;
  const list = useServerList({
    enabled: ready,
    resetKey: listResetKey,
    queryKey: [
      "admin-list",
      "payments",
      activeHostSlug,
      query,
      status,
      method,
      selectedPropertyId,
    ],
    fetchPage: (page, pageSize) =>
      fetchPaymentsList({
        page,
        pageSize,
        query,
        status,
        method,
        propertyId: selectedPropertyId,
      }),
  });

  const summary = useMemo(() => {
    const reservations = data.reservations.filter(
      (reservation) =>
        (selectedPropertyId === "all" ||
          reservation.propertyId === selectedPropertyId) &&
        !["cancelled", "expired"].includes(reservation.operationalStatus),
    );
    const reservationIds = new Set(reservations.map((item) => item.id));
    const payments = data.payments.filter((payment) =>
      reservationIds.has(payment.reservationId),
    );
    return {
      collected: payments
        .filter((payment) => payment.status === "paid")
        .reduce((total, payment) => total + payment.amount, 0),
      outstanding: reservations.reduce(
        (total, reservation) => total + reservation.balance,
        0,
      ),
      partialCount: payments.filter((payment) => payment.status === "partial")
        .length,
      refunded: payments
        .filter((payment) => payment.status === "refunded")
        .reduce((total, payment) => total + payment.refundedAmount, 0),
    };
  }, [data, selectedPropertyId]);

  const editingEntry = useMemo(() => {
    if (!editingId) {
      return undefined;
    }
    return buildPaymentLedger(data, { propertyId: "all" }).find(
      (entry) => entry.payment.id === editingId,
    );
  }, [data, editingId]);

  if (!ready) {
    return <PageSkeleton />;
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Portfolio"
        title="Payments"
        description="Review collection status, refunds, and reservation balances across the portfolio."
        actions={
          <Link
            href={deskHref("/reservations")}
            className={buttonStyles({ size: "sm", className: "text-xs" })}
          >
            <Receipt className="size-3.5" aria-hidden />
            Reservations
          </Link>
        }
      />

      <Card className="grid divide-y divide-line sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            {
              key: "paid",
              label: "Collected",
              value: formatCurrency(summary.collected),
              icon: CircleDollarSign,
              tone: "success",
              filterable: true,
            },
            {
              key: "outstanding",
              label: "Outstanding",
              value: formatCurrency(summary.outstanding),
              icon: TriangleAlert,
              tone: "warning",
              filterable: false,
            },
            {
              key: "partial",
              label: "Partial payments",
              value: String(summary.partialCount),
              icon: CreditCard,
              tone: "info",
              filterable: true,
            },
            {
              key: "refunded",
              label: "Refunded",
              value: formatCurrency(summary.refunded),
              icon: RotateCcw,
              tone: "neutral",
              filterable: true,
            },
          ] as const
        ).map((item) => (
          <StatCard
            key={item.key}
            compact
            label={item.label}
            value={item.value}
            icon={item.icon}
            tone={item.tone}
            selected={status === item.key}
            onClick={
              item.filterable
                ? () => setStatus(status === item.key ? "all" : item.key)
                : undefined
            }
          />
        ))}
      </Card>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              aria-label="Filter payments by status"
              className="w-40"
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
              className="w-40"
            >
              <option value="all">All methods</option>
              <option value="GCash">GCash</option>
              <option value="Maya">Maya</option>
              <option value="Bank transfer">Bank transfer</option>
              <option value="Card">Card</option>
              <option value="Cash">Cash</option>
            </Select>
            <Badge tone="neutral">{list.totalItems} shown</Badge>
          </div>
          <SearchInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search payments…"
            aria-label="Search payments"
            className="w-full lg:w-72"
          />
        </div>
        {list.error ? (
          <ListErrorState
            title="Could not load payments"
            error={list.error}
            fallbackDescription="Something went wrong while fetching payments."
            onRetry={() => void list.refetch()}
          />
        ) : list.totalItems ? (
          <>
            <Table>
              <Thead>
                <tr>
                  <Th>Reference</Th>
                  <Th>Guest</Th>
                  <Th>Booking</Th>
                  <Th>Method</Th>
                  <Th>Paid</Th>
                  <Th>Amount</Th>
                  <Th>Balance</Th>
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
                          entry.reservation?.totalAmount ??
                          entry.payment.amount,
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
                  return (
                    <Tr key={entry.payment.id}>
                      <Td>
                        <p className="text-[13px] font-medium text-ink">
                          {entry.payment.reference}
                        </p>
                        <p className="text-[10px] text-muted">Payment record</p>
                      </Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <Avatar
                            name={entry.guest?.fullName ?? "Unknown"}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-[12px] font-medium text-ink">
                              {entry.guest?.fullName ?? "Unlinked guest"}
                            </p>
                            <p className="truncate text-[10px] text-muted">
                              {entry.guest?.email ?? "—"}
                            </p>
                          </div>
                        </div>
                      </Td>
                      <Td>
                        <p className="text-[12px] text-ink">{entry.code}</p>
                        <p className="max-w-40 truncate text-[10px] text-muted">
                          {entry.property?.name ?? "—"}
                        </p>
                      </Td>
                      <Td className="text-[12px] text-muted">
                        {entry.payment.method}
                      </Td>
                      <Td className="text-[12px] text-muted">
                        {formatDateTime(entry.payment.paidAt)}
                      </Td>
                      <Td className="text-[13px] font-medium text-ink">
                        {formatCurrency(entry.payment.amount)}
                      </Td>
                      <Td className="text-[12px] text-muted">
                        {formatCurrency(entry.reservation?.balance ?? 0)}
                      </Td>
                      <Td>
                        <StatusBadge status={entry.payment.status} />
                      </Td>
                      <Td className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setEditingId(entry.payment.id)}
                          >
                            <Pencil className="size-3.5" aria-hidden />
                            Edit
                          </Button>
                          <DropdownMenu
                            label="Update"
                            size="sm"
                            variant="ghost"
                            items={quickActions.map((action) => ({
                              label: action.label,
                              disabled: action.disabled,
                              onSelect: () => {
                                void updatePayment(
                                  entry.payment.id,
                                  action.patch,
                                )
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
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-ink">
              Payment transactions
            </p>
            <p className="text-[11px] text-muted">
              Immutable charge and refund records created by bookings and staff
              refunds.
            </p>
          </div>
          <Badge tone="neutral">
            {data.paymentTransactions.length} records
          </Badge>
        </div>
        {data.paymentTransactions.length ? (
          <ul className="divide-y divide-line">
            {data.paymentTransactions
              .toSorted((first, second) =>
                second.createdAt.localeCompare(first.createdAt),
              )
              .slice(0, 6)
              .map((transaction) => {
                const reservation = data.reservations.find(
                  (item) => item.id === transaction.reservationId,
                );
                return (
                  <li
                    key={transaction.id}
                    className="flex flex-wrap items-center gap-3 px-4 py-3 text-xs"
                  >
                    <Badge
                      tone={transaction.kind === "refund" ? "warning" : "info"}
                    >
                      {transaction.kind === "refund" ? "Refund" : "Charge"}
                    </Badge>
                    <span className="font-medium text-ink">
                      {formatCurrency(transaction.amount)}
                    </span>
                    <span className="text-muted">
                      {transaction.method} · {transaction.reference}
                    </span>
                    {reservation ? (
                      <span className="font-mono text-[11px] text-muted">
                        {reservation.code}
                      </span>
                    ) : null}
                    <span className="text-muted">
                      {humanize(transaction.state)}
                    </span>
                    <span className="ml-auto text-[11px] text-muted">
                      {formatDateTime(transaction.createdAt)}
                    </span>
                  </li>
                );
              })}
          </ul>
        ) : (
          <EmptyState
            icon={<Receipt className="size-4" aria-hidden />}
            title="No transactions yet"
            description="Successful public bookings and recorded refunds will appear here."
          />
        )}
      </Card>

      {editingEntry ? (
        <PaymentEditDialog
          key={editingEntry.payment.id}
          entry={editingEntry}
          onClose={() => setEditingId(null)}
        />
      ) : null}
    </div>
  );
}
