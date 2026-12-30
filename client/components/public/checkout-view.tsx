"use client";

import { PublicContainer } from "@/components/layout/public/public-container";
import { PublicPageHeading } from "@/components/layout/public/public-page-heading";
import { useAppData } from "@/components/providers/app-data-provider";
import { PricingSummary } from "@/components/public/pricing-summary";
import { RoomTypeVisual } from "@/components/public/room-type-card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { RadioCard } from "@/components/ui/radio";
import { StayTimeFields } from "@/components/ui/stay-time-fields";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatCountdown, useHoldCountdown } from "@/hooks/use-hold-countdown";
import { usePublicHref } from "@/hooks/use-public-href";
import { useToday } from "@/hooks/use-today";
import { userFacingError } from "@/lib/api-error";
import {
  addHours,
  formatDate,
  formatDateTime,
  formatStayWindow,
  normalizeStayTimestamp,
} from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import {
  isStrictEmail,
  isStrictInternationalPhone,
  isStrictPersonName,
} from "@/lib/phone";
import {
  calculateStayPricing,
  depositIsAvailable,
  snapshotStayUnits,
  validateStayWindow,
} from "@/controllers/stay-pricing";
import type { PaymentMethod, PaymentOption } from "@/controllers/domain-types";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CalendarDays,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  CreditCard,
  Landmark,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

const checkoutSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the lead guest's full name.")
    .max(80, "Use 80 characters or fewer.")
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
  address: z.string().trim().min(4, "Enter a street address."),
  city: z.string().trim().min(2, "Enter a city or municipality."),
  country: z.string().trim().min(2, "Enter a country."),
  additionalGuests: z.string().max(400, "Keep this under 400 characters."),
  specialRequests: z.string().max(600, "Keep this under 600 characters."),
  paymentOption: z.enum(["full", "deposit"]),
  method: z.enum(["GCash", "Maya", "Bank transfer", "Card", "Cash"]),
});

type CheckoutValues = z.infer<typeof checkoutSchema>;

const paymentMethods: PaymentMethod[] = [
  "GCash",
  "Maya",
  "Bank transfer",
  "Card",
  "Cash",
];

export function CheckoutView({ roomTypeId }: { roomTypeId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const today = useToday();
  const publicHref = usePublicHref();
  const {
    data,
    ready,
    beginBookingCheckout,
    processBookingPayment,
    releaseBookingHold,
  } = useAppData();
  const [createdAttemptId, setCreatedAttemptId] = useState<string | null>(null);
  const [dismissedAttemptIds, setDismissedAttemptIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [paymentError, setPaymentError] = useState("");
  const [paying, setPaying] = useState<
    "success" | "failure" | "cancelled" | null
  >(null);
  const payingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);

  const defaultCheckIn =
    normalizeStayTimestamp(params.get("checkIn") || "") ||
    (today ? `${today}T14:00` : "");
  const defaultCheckOut =
    normalizeStayTimestamp(params.get("checkOut") || "") ||
    (defaultCheckIn
      ? addHours(defaultCheckIn, Math.max(4, data.settings.minimumHours))
      : "");
  const [stayOverride, setStayOverride] = useState<{
    checkIn: string;
    checkOut: string;
  } | null>(null);
  const checkIn = stayOverride?.checkIn ?? defaultCheckIn;
  const checkOut = stayOverride?.checkOut ?? defaultCheckOut;
  const adults = Math.max(
    1,
    Math.floor(Number(params.get("adults") ?? 2)) || 1,
  );
  const children = Math.max(
    0,
    Math.floor(Number(params.get("children") ?? 0)) || 0,
  );

  const form = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      country: "Philippines",
      additionalGuests: "",
      specialRequests: "",
      paymentOption: "full",
      method: "GCash",
    },
  });

  const [watchedPaymentOption, watchedFullName, watchedEmail, watchedAddress] =
    useWatch({
      control: form.control,
      name: ["paymentOption", "fullName", "email", "address"],
    });
  const paymentOption: PaymentOption =
    watchedPaymentOption === "deposit" ? "deposit" : "full";
  const fullNameValid =
    Boolean(watchedFullName?.trim()) &&
    isStrictPersonName(watchedFullName ?? "");
  const emailValid =
    Boolean(watchedEmail?.trim()) && isStrictEmail(watchedEmail ?? "");
  const addressValid = (watchedAddress ?? "").trim().length >= 5;

  const roomType = data.roomTypes.find((item) => item.id === roomTypeId);
  const property = roomType
    ? data.properties.find((item) => item.id === roomType.propertyId)
    : undefined;
  const validation = validateStayWindow(
    checkIn,
    checkOut,
    today || undefined,
    data.settings.minimumHours,
  );

  const resumableAttempt = data.bookingAttempts.find(
    (attempt) =>
      !dismissedAttemptIds.has(attempt.id) &&
      attempt.status === "PENDING_PAYMENT" &&
      attempt.roomTypeId === roomTypeId &&
      attempt.checkIn === checkIn &&
      attempt.checkOut === checkOut &&
      attempt.adults === adults &&
      attempt.children === children,
  );
  const attempt = createdAttemptId
    ? data.bookingAttempts.find((item) => item.id === createdAttemptId)
    : resumableAttempt;
  const activeAttempt = attempt;
  const hold = activeAttempt
    ? data.bookingHolds.find((item) => item.id === activeAttempt.holdId)
    : undefined;
  const remainingSeconds = useHoldCountdown(
    hold?.status === "active" && activeAttempt?.status === "PENDING_PAYMENT"
      ? hold.expiresAt
      : null,
  );
  const holdState: "active" | "cancelled" | "failed" | "expired" =
    hold?.status === "active" &&
    remainingSeconds > 0 &&
    activeAttempt?.status === "PENDING_PAYMENT"
      ? "active"
      : activeAttempt?.status === "CANCELLED" || hold?.status === "released"
        ? "cancelled"
        : activeAttempt?.status === "PAYMENT_FAILED"
          ? "failed"
          : "expired";
  const holdInactive = holdState !== "active";
  const holdBannerCopy = {
    cancelled: {
      badgeTone: "neutral" as const,
      badge: "Hold released",
      boxClass: "border-line bg-canvas/60",
      heading: "Booking cancelled",
      body: "No payment has been taken. Your room hold has been released. Start again whenever you are ready.",
    },
    failed: {
      badgeTone: "danger" as const,
      badge: "Payment failed",
      boxClass: "border-danger/25 bg-danger/6",
      heading: "Payment could not be completed",
      body: "No payment has been taken for this session. Start again to check the room and try paying again.",
    },
    expired: {
      badgeTone: "danger" as const,
      badge: "Hold expired",
      boxClass: "border-danger/25 bg-danger/6",
      heading: "Your room hold has expired",
      body: "No payment has been taken for this session. Start again to check the room and create a fresh hold.",
    },
  };

  useEffect(() => {
    if (!activeAttempt) {
      return;
    }
    form.reset({
      fullName: activeAttempt.guest.fullName,
      email: activeAttempt.guest.email,
      phone: activeAttempt.guest.phone,
      address: activeAttempt.guest.address,
      city: activeAttempt.guest.city,
      country: activeAttempt.guest.country,
      additionalGuests: activeAttempt.additionalGuests.join("\n"),
      specialRequests: activeAttempt.specialRequests,
      paymentOption: activeAttempt.paymentOption,
      method: activeAttempt.method,
    });
  }, [activeAttempt, form]);

  if (!ready || !today) {
    return <PageSkeleton contentClassName="h-[680px]" />;
  }

  if (!roomType || !property) {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
        <Card>
          <EmptyState
            icon={<CircleAlert className="size-4" aria-hidden />}
            title="Room type not found"
            description="This room may no longer be sold, or the link may be incomplete."
            action={
              <Link
                href={publicHref("/search")}
                className={buttonStyles({ variant: "primary", size: "sm" })}
              >
                Check availability
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  if (!validation.valid) {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
        <Card>
          <EmptyState
            icon={<CalendarDays className="size-4" aria-hidden />}
            title="Choose valid stay dates"
            description={validation.message}
            action={
              <Link
                href={publicHref(
                  `/search?property=${encodeURIComponent(property.slug)}`,
                )}
                className={buttonStyles({ variant: "primary", size: "sm" })}
              >
                Pick your dates
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  const guestTotal = adults + children;
  if (roomType.capacity < guestTotal) {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
        <Card>
          <EmptyState
            icon={<Users className="size-4" aria-hidden />}
            title="This room is too small for your party"
            description={`${roomType.name} sleeps up to ${roomType.capacity} guests. Search again for a larger room type.`}
            action={
              <Link
                href={publicHref("/search")}
                className={buttonStyles({ variant: "primary", size: "sm" })}
              >
                Search larger rooms
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  const livePricing = calculateStayPricing({
    hourlyRate: roomType.baseRate,
    checkIn,
    checkOut,
    settings: data.settings,
    paymentOption,
  });
  const displayedPricing = activeAttempt?.pricing ?? livePricing;
  const canChooseDeposit = depositIsAvailable(livePricing.total, data.settings);

  const startOver = async () => {
    if (hold && holdState === "active") {
      try {
        await releaseBookingHold(hold.id);
      } catch {
        // Hold may have already expired server-side; still allow starting fresh.
      }
    }
    if (activeAttempt) {
      setDismissedAttemptIds((prev) => {
        const next = new Set(prev);
        next.add(activeAttempt.id);
        return next;
      });
    }
    setCreatedAttemptId(null);
    setPaymentError("");
  };

  const onSubmit = async (values: CheckoutValues) => {
    setPaymentError("");
    try {
      const result = await beginBookingCheckout({
        roomTypeId,
        checkIn,
        checkOut,
        adults,
        children,
        guest: {
          fullName: values.fullName,
          email: values.email,
          phone: values.phone,
          address: values.address,
          city: values.city,
          country: values.country,
        },
        additionalGuests: values.additionalGuests
          .split("\n")
          .map((name) => name.trim())
          .filter(Boolean),
        specialRequests: values.specialRequests.trim(),
        paymentOption: values.paymentOption,
        method: values.method,
      });
      if (!result.ok) {
        setPaymentError(result.message);
        return;
      }
      setCreatedAttemptId(result.attempt.id);
    } catch (error) {
      setPaymentError(
        userFacingError(error, "Unable to hold this room right now."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const pay = async (outcome: "success" | "failure" | "cancelled") => {
    if (!activeAttempt || payingRef.current || holdInactive) {
      return;
    }
    payingRef.current = true;
    setPaying(outcome);
    setPaymentError("");
    try {
      const result = await processBookingPayment(activeAttempt.id, outcome);
      if (result.ok) {
        router.push(`/booking/confirmation/${result.confirmationToken}`);
        return;
      }
      setPaymentError(result.message);
    } catch (error) {
      setPaymentError(
        userFacingError(error, "Unable to process payment right now."),
      );
    } finally {
      payingRef.current = false;
      setPaying(null);
    }
  };

  const searchBack = publicHref(
    `/search?${new URLSearchParams({
      property: property.slug,
      checkIn,
      checkOut,
      adults: String(adults),
      children: String(children),
    }).toString()}`,
  );

  return (
    <PublicContainer>
      <PublicPageHeading
        breadcrumbs={[
          { label: "Availability", href: searchBack },
          { label: "Checkout" },
        ]}
        eyebrow="Secure checkout"
        title="Complete your booking"
        description={`${property.name} · ${roomType.name}`}
        actions={
          <Badge tone="neutral">
            <LockKeyhole className="size-3" aria-hidden /> Encrypted session
          </Badge>
        }
      />

      <div className="mt-7 grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <RoomTypeVisual
              property={property}
              roomType={roomType}
              className="h-36"
            />
            <CardBody className="grid gap-3 text-xs text-muted sm:grid-cols-3">
              <span className="flex flex-col gap-2">
                <span className="flex items-center gap-2">
                  <CalendarDays className="size-4 text-primary" aria-hidden />
                  <span>
                    <strong className="block text-ink">
                      {formatStayWindow(checkIn, checkOut)}
                    </strong>
                    {livePricing.hours}{" "}
                    {livePricing.hours === 1 ? "hour" : "hours"}
                    {livePricing.hours === 24 ? " · Full day" : ""}
                  </span>
                </span>
                {!activeAttempt ? (
                  <StayTimeFields
                    idPrefix="checkout-stay"
                    checkIn={checkIn}
                    checkOut={checkOut}
                    minimumHours={data.settings.minimumHours}
                    onChange={(next) => setStayOverride(next)}
                  />
                ) : null}
              </span>
              <span className="flex items-center gap-2">
                <Users className="size-4 text-primary" aria-hidden />
                <span>
                  <strong className="block text-ink">
                    {adults} {adults === 1 ? "adult" : "adults"}
                    {children
                      ? `, ${children} ${children === 1 ? "child" : "children"}`
                      : ""}
                  </strong>
                  Sleeps up to {roomType.capacity}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <CreditCard className="size-4 text-primary" aria-hidden />
                <span>
                  <strong className="block text-ink">
                    {formatCurrency(displayedPricing.dueNow)} due now
                  </strong>
                  {formatCurrency(displayedPricing.remainingBalance)} later
                </span>
              </span>
            </CardBody>
          </Card>

          {paymentError ? <Alert tone="danger">{paymentError}</Alert> : null}

          {!activeAttempt ? (
            <form
              onSubmitCapture={(event) => {
                if (submitting) {
                  event.preventDefault();
                  return;
                }
                setSubmitting(true);
              }}
              onSubmit={form.handleSubmit(onSubmit, () => setSubmitting(false))}
              noValidate
            >
              <div className="space-y-5">
                <Card>
                  <CardHeader>
                    <CardTitle>Guest details</CardTitle>
                    <Badge tone="neutral">Lead guest</Badge>
                  </CardHeader>
                  <CardBody className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Full name"
                      htmlFor="checkout-name"
                      required
                      error={form.formState.errors.fullName?.message}
                      className="sm:col-span-2"
                    >
                      <Input
                        id="checkout-name"
                        autoComplete="name"
                        placeholder="As shown on your ID"
                        invalid={Boolean(form.formState.errors.fullName)}
                        valid={fullNameValid}
                        {...form.register("fullName")}
                      />
                    </Field>
                    <Field
                      label="Email address"
                      htmlFor="checkout-email"
                      required
                      error={form.formState.errors.email?.message}
                      hint="Your confirmation and guest portal link go here."
                    >
                      <Input
                        id="checkout-email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        invalid={Boolean(form.formState.errors.email)}
                        valid={emailValid}
                        {...form.register("email")}
                      />
                    </Field>
                    <Field
                      label="Mobile number"
                      htmlFor="checkout-phone"
                      required
                      error={form.formState.errors.phone?.message}
                    >
                      <Controller
                        control={form.control}
                        name="phone"
                        render={({ field }) => (
                          <PhoneInput
                            id="checkout-phone"
                            value={field.value}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            invalid={Boolean(form.formState.errors.phone)}
                          />
                        )}
                      />
                    </Field>
                    <Field
                      label="Street address"
                      htmlFor="checkout-address"
                      required
                      error={form.formState.errors.address?.message}
                      className="sm:col-span-2"
                    >
                      <Input
                        id="checkout-address"
                        autoComplete="street-address"
                        valid={addressValid}
                        placeholder="House, street, barangay"
                        invalid={Boolean(form.formState.errors.address)}
                        {...form.register("address")}
                      />
                    </Field>
                    <Field
                      label="City / municipality"
                      htmlFor="checkout-city"
                      required
                      error={form.formState.errors.city?.message}
                    >
                      <Input
                        id="checkout-city"
                        autoComplete="address-level2"
                        placeholder="Makati"
                        invalid={Boolean(form.formState.errors.city)}
                        {...form.register("city")}
                      />
                    </Field>
                    <Field
                      label="Country"
                      htmlFor="checkout-country"
                      required
                      error={form.formState.errors.country?.message}
                    >
                      <Input
                        id="checkout-country"
                        autoComplete="country-name"
                        invalid={Boolean(form.formState.errors.country)}
                        {...form.register("country")}
                      />
                    </Field>
                    <Field
                      label="Additional guest names"
                      htmlFor="checkout-additional"
                      error={form.formState.errors.additionalGuests?.message}
                      hint="One name per line. Optional."
                      className="sm:col-span-2"
                    >
                      <Textarea
                        id="checkout-additional"
                        rows={2}
                        placeholder={"Jamie Santos\nAlex Cruz"}
                        invalid={Boolean(
                          form.formState.errors.additionalGuests,
                        )}
                        {...form.register("additionalGuests")}
                      />
                    </Field>
                    <Field
                      label="Special requests"
                      htmlFor="checkout-requests"
                      error={form.formState.errors.specialRequests?.message}
                      hint="We will pass this to the property team. Requests are not guaranteed."
                      className="sm:col-span-2"
                    >
                      <Textarea
                        id="checkout-requests"
                        placeholder="Late arrival, cot, quiet room…"
                        invalid={Boolean(form.formState.errors.specialRequests)}
                        {...form.register("specialRequests")}
                      />
                    </Field>
                  </CardBody>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Payment option</CardTitle>
                    <Badge tone="primary">
                      <ShieldCheck className="size-3" aria-hidden /> Simulated
                    </Badge>
                  </CardHeader>
                  <CardBody className="space-y-4">
                    <fieldset className="grid gap-3 sm:grid-cols-2">
                      <legend className="sr-only">Payment option</legend>
                      <RadioCard
                        selected={paymentOption === "full"}
                        label="Pay in full"
                        description={`${formatCurrency(livePricing.total)} now. Nothing else to pay at the property.`}
                        value="full"
                        icon={
                          <Sparkles
                            className="size-4 text-primary"
                            aria-hidden
                          />
                        }
                        {...form.register("paymentOption")}
                      />
                      <RadioCard
                        selected={paymentOption === "deposit"}
                        label="Pay a deposit"
                        description={
                          canChooseDeposit ? (
                            <>
                              {formatCurrency(livePricing.depositAmount)} now,{" "}
                              {formatCurrency(
                                Math.max(
                                  0,
                                  livePricing.total - livePricing.depositAmount,
                                ),
                              )}{" "}
                              later. {data.settings.depositValue}
                              {data.settings.depositPolicy === "percentage"
                                ? "%"
                                : " PHP"}{" "}
                              deposit policy.
                            </>
                          ) : (
                            "A deposit is not available for this stay."
                          )
                        }
                        value="deposit"
                        disabled={!canChooseDeposit}
                        icon={
                          <Landmark
                            className="size-4 text-primary"
                            aria-hidden
                          />
                        }
                        {...form.register("paymentOption")}
                      />
                    </fieldset>
                    <Field
                      label="Payment method"
                      htmlFor="checkout-method"
                      required
                      error={form.formState.errors.method?.message}
                      hint="Simulated payment methods only. No card details are collected."
                    >
                      <Select
                        id="checkout-method"
                        invalid={Boolean(form.formState.errors.method)}
                        {...form.register("method")}
                      >
                        {paymentMethods.map((method) => (
                          <option key={method} value={method}>
                            {method}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      fullWidth
                      loading={submitting}
                    >
                      Continue to payment
                      <ChevronRight className="size-4" aria-hidden />
                    </Button>
                    <p className="text-center text-[11px] leading-5 text-muted">
                      This creates a temporary hold on the room for{" "}
                      {data.settings.holdMinutes} minutes while you pay.
                    </p>
                  </CardBody>
                </Card>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              <Card>
                <CardHeader>
                  <CardTitle>Guest details</CardTitle>
                  <Button variant="ghost" size="sm" onClick={startOver}>
                    Start over
                  </Button>
                </CardHeader>
                <CardBody className="grid gap-3 text-xs leading-5 text-muted sm:grid-cols-2">
                  <p>
                    <span className="block text-[10px] tracking-widest uppercase">
                      Lead guest
                    </span>
                    <span className="text-ink">
                      {activeAttempt.guest.fullName}
                    </span>
                  </p>
                  <p>
                    <span className="block text-[10px] tracking-widest uppercase">
                      Contact
                    </span>
                    <span className="text-ink">
                      {activeAttempt.guest.email} · {activeAttempt.guest.phone}
                    </span>
                  </p>
                  <p className="sm:col-span-2">
                    <span className="block text-[10px] tracking-widest uppercase">
                      Address
                    </span>
                    <span className="text-ink">
                      {activeAttempt.guest.address}, {activeAttempt.guest.city},{" "}
                      {activeAttempt.guest.country}
                    </span>
                  </p>
                  {activeAttempt.additionalGuests.length ? (
                    <p className="sm:col-span-2">
                      <span className="block text-[10px] tracking-widest uppercase">
                        Additional guests
                      </span>
                      <span className="text-ink">
                        {activeAttempt.additionalGuests.join(", ")}
                      </span>
                    </p>
                  ) : null}
                  {activeAttempt.specialRequests ? (
                    <p className="sm:col-span-2">
                      <span className="block text-[10px] tracking-widest uppercase">
                        Special requests
                      </span>
                      <span className="text-ink">
                        {activeAttempt.specialRequests}
                      </span>
                    </p>
                  ) : null}
                </CardBody>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Payment</CardTitle>
                  <Badge
                    tone={
                      holdState === "active"
                        ? "success"
                        : holdBannerCopy[holdState].badgeTone
                    }
                  >
                    <Clock3 className="size-3" aria-hidden />
                    {holdState === "active"
                      ? `${formatCountdown(remainingSeconds)} remaining`
                      : holdBannerCopy[holdState].badge}
                  </Badge>
                </CardHeader>
                <CardBody className="space-y-4">
                  <div
                    className={`rounded-card border p-4 ${
                      holdState === "active"
                        ? "border-line bg-canvas/60"
                        : holdBannerCopy[holdState].boxClass
                    }`}
                    role={holdState === "active" ? "timer" : "status"}
                    aria-label={
                      holdState === "active"
                        ? "Room hold countdown"
                        : holdBannerCopy[holdState].badge
                    }
                  >
                    <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                      {holdState === "active" ? (
                        <CircleCheck
                          className="size-4 text-success"
                          aria-hidden
                        />
                      ) : holdState === "cancelled" ? (
                        <CircleAlert
                          className="size-4 text-muted"
                          aria-hidden
                        />
                      ) : (
                        <CircleAlert
                          className="size-4 text-danger"
                          aria-hidden
                        />
                      )}
                      {holdState === "active"
                        ? "Your room is held while you pay"
                        : holdBannerCopy[holdState].heading}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-muted">
                      {holdState === "active"
                        ? `Held until ${hold ? formatDateTime(hold.expiresAt) : "—"}. Complete payment before the hold expires.`
                        : holdBannerCopy[holdState].body}
                    </p>
                  </div>

                  <div className="grid gap-3 rounded-card border border-line p-4 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted">Payment method</span>
                      <span className="font-medium text-ink">
                        {activeAttempt.method}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted">
                        {activeAttempt.paymentOption === "deposit"
                          ? "Deposit due now"
                          : "Total due now"}
                      </span>
                      <span className="text-lg font-semibold text-ink">
                        {formatCurrency(activeAttempt.pricing.dueNow)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="text-muted">Remaining balance</span>
                      <span className="text-ink">
                        {formatCurrency(activeAttempt.pricing.remainingBalance)}
                      </span>
                    </div>
                  </div>

                  {holdInactive ? (
                    <Button
                      variant="primary"
                      size="lg"
                      fullWidth
                      onClick={startOver}
                    >
                      Start a new booking
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="primary"
                        size="lg"
                        fullWidth
                        loading={paying === "success"}
                        disabled={paying !== null}
                        onClick={() => pay("success")}
                      >
                        Pay {formatCurrency(activeAttempt.pricing.dueNow)}
                      </Button>
                      <Button
                        variant="ghost"
                        loading={paying === "cancelled"}
                        disabled={paying !== null}
                        onClick={() => pay("cancelled")}
                      >
                        Cancel and release hold
                      </Button>
                    </>
                  )}

                  <p className="rounded-control bg-canvas px-3 py-2.5 text-[11px] leading-5 text-muted">
                    A booking is confirmed only after payment succeeds. Pricing
                    and tax settings are taken from workspace settings at
                    checkout time.
                  </p>
                </CardBody>
              </Card>
            </div>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card>
            <CardHeader>
              <CardTitle>Price summary</CardTitle>
              <Badge tone="neutral">
                {"hours" in displayedPricing
                  ? displayedPricing.hours
                  : snapshotStayUnits(displayedPricing).hours}{" "}
                {("hours" in displayedPricing
                  ? displayedPricing.hours
                  : snapshotStayUnits(displayedPricing).hours) === 1
                  ? "hour"
                  : "hours"}
              </Badge>
            </CardHeader>
            <CardBody className="space-y-4">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {roomType.name}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {property.name} · {property.city}
                </p>
                <p className="mt-2 text-[11px] text-muted">
                  {formatStayWindow(checkIn, checkOut)} · {adults}{" "}
                  {adults === 1 ? "adult" : "adults"}
                  {children
                    ? `, ${children} ${children === 1 ? "child" : "children"}`
                    : ""}
                </p>
              </div>
              <div className="border-t border-line pt-4">
                <PricingSummary pricing={displayedPricing} />
              </div>
              <p className="text-[11px] leading-5 text-muted">
                {data.settings.cancellationPolicy}
              </p>
            </CardBody>
          </Card>
          <div className="rounded-card border border-line bg-surface/60 p-4 text-[11px] leading-5 text-muted">
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              <ShieldCheck className="size-3.5 text-success" aria-hidden />
              Instant confirmation
            </p>
            <p className="mt-1.5">
              After payment succeeds you will receive a booking reference and a
              private guest portal link for arrival details and self check-in.
            </p>
          </div>
        </aside>
      </div>
    </PublicContainer>
  );
}
