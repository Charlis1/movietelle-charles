"use client";

import { AccessStatus } from "@/components/guest/access-status";
import {
  fetchCheckInContext,
  uploadGuestIdDocument,
} from "@/controllers/guest-controller";
import {
  buildRegistrationValues,
  emptyRegistrationValues,
  registrationSchema,
  stepFields,
  stepMeta,
  toRegistration,
  type RegistrationFormValues,
} from "@/components/guest/registration-schema";
import { ReviewSection } from "@/components/guest/review-section";
import { StaySummary } from "@/components/guest/stay-summary";
import { Stepper } from "@/components/guest/stepper";
import { SubmissionConfirmation } from "@/components/guest/submission-confirmation";
import { GuestContainer } from "@/components/layout/guest/guest-container";
import { GuestPageHeading } from "@/components/layout/guest/guest-page-heading";
import { useAppData } from "@/components/providers/app-data-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { FileDropzone } from "@/components/ui/file-dropzone";
import { Checkbox } from "@/components/ui/form-controls";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  FileCheck2,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";

const idTypes = [
  "Philippine ID",
  "Driver's License",
  "Passport",
  "Senior Citizen ID",
  "UMID",
  "Other valid ID",
];

function draftKey(token: string) {
  return `movietelle:registration-draft:${token}`;
}

function WizardSkeleton() {
  return (
    <GuestContainer>
      <div
        className="mx-auto flex max-w-80 items-center justify-center gap-3 rounded-full border border-line bg-surface px-4 py-2 text-xs text-muted"
        aria-busy="true"
        aria-label="Loading check-in registration"
      >
        <span>Step 1</span>
        <span aria-hidden>·</span>
        <span>Step 2</span>
        <span aria-hidden>·</span>
        <span>Step 3</span>
      </div>
      <div className="mt-8 rounded-card border border-line bg-surface px-6 py-5">
        <p className="font-mono text-[11px] tracking-[0.06em] text-muted uppercase">
          Guest pre-arrival check-in
        </p>
        <h1 className="mt-1 font-heading text-2xl font-normal text-ink">
          Complete your registration
        </h1>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4 rounded-card border border-line bg-surface p-6">
          <h2 className="font-heading text-lg font-normal text-ink">
            Guest information
          </h2>
          <div className="space-y-3">
            {[
              "Full name",
              "Email address",
              "Mobile number",
              "Government ID",
            ].map((label) => (
              <div key={label} className="space-y-1.5">
                <p className="text-xs font-medium text-ink">{label}</p>
                <div className="h-10 w-full rounded-control border border-line bg-canvas px-3 py-2 text-sm">
                  <Skeleton>Placeholder value</Skeleton>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-4 rounded-card border border-line bg-surface p-6">
          <h2 className="font-heading text-lg font-normal text-ink">
            Stay summary
          </h2>
          <div className="space-y-2.5 text-sm">
            <Skeleton as="div" className="block">
              Deluxe Suite · 2 nights
            </Skeleton>
            <Skeleton as="div" className="block">
              Check-in Jan 15, 2026 · 14:00
            </Skeleton>
            <Skeleton as="div" className="block">
              Check-out Jan 17, 2026 · 12:00
            </Skeleton>
          </div>
        </div>
      </div>
    </GuestContainer>
  );
}

function ContextLoadError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  const errorCode =
    error && typeof error === "object" && "code" in error
      ? (error as { code?: string }).code
      : undefined;
  const isExpired = errorCode === "expired";
  const isTransient =
    Boolean(error) &&
    errorCode !== "not_found" &&
    errorCode !== "expired" &&
    errorCode !== "invalid";

  return (
    <div className="mx-auto flex min-h-[70vh] w-full max-w-lg flex-col items-center justify-center px-5 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-danger/10 text-danger">
        <CircleAlert className="size-6" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-semibold tracking-[-0.03em] text-ink">
        {isTransient
          ? "Could not load your registration"
          : isExpired
            ? "This check-in link has expired"
            : "This check-in link is not valid"}
      </h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        {isTransient
          ? userFacingError(
              error,
              "Please check your connection and try again.",
            )
          : isExpired
            ? "This booking link is no longer active. Contact the property if you need help with your stay."
            : "The link may have expired or been replaced. Ask the property to issue a fresh booking link, or look up your reservation with your reference and email."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {isTransient ? (
          <Button variant="primary" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
        <Link
          href="/check-in"
          className={buttonStyles({
            variant: isTransient ? "secondary" : "primary",
          })}
        >
          Look up my booking
        </Link>
      </div>
    </div>
  );
}

function ReviewRow({
  label,
  value,
  onEdit,
}: {
  label?: string;
  value?: string;
  onEdit: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-3 last:border-0">
      <div className="min-w-0">
        <p className="text-[11px] text-muted">{label}</p>
        <p className="mt-0.5 wrap-break-word text-[13px] text-ink">
          {value || "—"}
        </p>
      </div>
      <button
        type="button"
        onClick={onEdit}
        className="shrink-0 text-[11px] font-medium text-primary hover:underline"
      >
        Edit
      </button>
    </div>
  );
}

export function RegistrationWizard({ token }: { token: string }) {
  const { data, submitGuestRegistration } = useAppData();
  const queryClient = useQueryClient();
  const normalizedToken = token.trim().toLowerCase();
  const contextQuery = useQuery({
    queryKey: ["check-in-context", normalizedToken],
    queryFn: () => fetchCheckInContext(normalizedToken),
    enabled: Boolean(normalizedToken),
    retry: false,
  });

  const reservation = contextQuery.data?.reservation;
  const guest = contextQuery.data?.guest;
  const property = contextQuery.data?.property;
  const room = contextQuery.data?.room;
  const existingRegistration =
    contextQuery.data?.registration ??
    data.registrations.find((item) => item.reservationId === reservation?.id);

  const form = useForm<RegistrationFormValues>({
    resolver: zodResolver(registrationSchema),
    mode: "onBlur",
    reValidateMode: "onChange",
    defaultValues: emptyRegistrationValues(),
  });
  const {
    control,
    register,
    setValue,
    reset,
    trigger,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = form;
  const values = useWatch({ control });
  const { fields, append, remove } = useFieldArray({
    control,
    name: "occupants",
  });

  const [step, setStep] = useState(0);
  const [initialized, setInitialized] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [idFile, setIdFile] = useState<File | null>(null);
  const [reattachIdNotice, setReattachIdNotice] = useState(false);
  const latestDraftRef = useRef<{
    values: typeof values;
    step: number;
  }>({ values, step });
  const { toast } = useToast();

  useEffect(() => {
    latestDraftRef.current = { values, step };
  }, [values, step]);

  useEffect(() => {
    if (!reservation || !guest) {
      return;
    }
    const timer = window.setTimeout(() => {
      let initial = buildRegistrationValues({
        guest,
        reservation,
        registration: existingRegistration,
      });
      let needsReattach = false;
      try {
        const raw = window.localStorage.getItem(draftKey(normalizedToken));
        if (raw) {
          const parsedJson: unknown = JSON.parse(raw);
          if (!parsedJson || typeof parsedJson !== "object") {
            throw new Error("Draft is not an object");
          }
          const parsed = parsedJson as Partial<RegistrationFormValues> & {
            step?: number;
            values?: Partial<RegistrationFormValues>;
          };
          const draft = parsed.values ?? parsed;
          initial = {
            primaryGuest: { ...initial.primaryGuest, ...draft.primaryGuest },
            occupants: Array.isArray(draft.occupants)
              ? draft.occupants
              : initial.occupants,
            identification: {
              ...initial.identification,
              type: draft.identification?.type ?? initial.identification.type,
              number:
                draft.identification?.number ?? initial.identification.number,
              notes:
                draft.identification?.notes ?? initial.identification.notes,
            },
            agreements: { ...initial.agreements, ...draft.agreements },
          };
          if (typeof parsed.step === "number") {
            const clampedStep = Math.min(
              Math.max(parsed.step, 0),
              stepMeta.length - 1,
            );
            if (clampedStep > 2 && !initial.identification.documentName) {
              setStep(2);
              needsReattach = true;
            } else {
              setStep(clampedStep);
            }
          }
        }
      } catch {}
      setReattachIdNotice(needsReattach);
      reset(initial);
      setInitialized(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [reservation, guest, existingRegistration, normalizedToken, reset]);

  useEffect(() => {
    if (!initialized || submitted) {
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          draftKey(normalizedToken),
          JSON.stringify({ values, step }),
        );
      } catch {}
    }, 350);
    return () => window.clearTimeout(timer);
  }, [values, step, initialized, submitted, normalizedToken]);

  useEffect(() => {
    if (!initialized || submitted) {
      return;
    }
    const flushDraft = () => {
      try {
        window.localStorage.setItem(
          draftKey(normalizedToken),
          JSON.stringify(latestDraftRef.current),
        );
      } catch {}
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushDraft();
      }
    };
    window.addEventListener("pagehide", flushDraft);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushDraft);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [initialized, submitted, normalizedToken]);

  const goNext = useCallback(async () => {
    const fieldsToValidate = stepFields[step];
    const valid =
      fieldsToValidate.length === 0 || (await trigger(fieldsToValidate));
    if (valid) {
      setStep((current) => Math.min(current + 1, stepMeta.length - 1));
    }
  }, [step, trigger]);

  const startOver = useCallback(() => {
    try {
      window.localStorage.removeItem(draftKey(normalizedToken));
    } catch {}
    if (guest && reservation) {
      reset(buildRegistrationValues({ guest, reservation }));
    } else {
      reset(emptyRegistrationValues());
    }
    setIdFile(null);
    setStep(0);
  }, [normalizedToken, guest, reservation, reset]);

  const submitRegistration = handleSubmit(
    async (formValues) => {
      if (!reservation) {
        return;
      }
      try {
        const identification = { ...formValues.identification };
        let documentKey =
          existingRegistration?.identification.documentKey ?? null;
        if (idFile) {
          const uploaded = await uploadGuestIdDocument(normalizedToken, idFile);
          identification.documentName = uploaded.documentName;
          documentKey = uploaded.key;
        }
        await submitGuestRegistration(
          toRegistration({
            values: {
              ...formValues,
              identification,
            },
            reservation,
            token: normalizedToken,
            existingId: existingRegistration?.id,
            documentKey,
          }),
        );
        try {
          window.localStorage.removeItem(draftKey(normalizedToken));
        } catch {}
        await queryClient.invalidateQueries({
          queryKey: ["check-in-context", normalizedToken],
        });
        setSubmitted(true);
      } catch (error) {
        toast.error("Could not submit registration", {
          description: userFacingError(
            error,
            "Check your details and try again.",
          ),
        });
      }
    },
    (formErrors) => {
      if (formErrors.primaryGuest) {
        setStep(0);
      } else if (formErrors.occupants) {
        setStep(1);
      } else if (formErrors.identification) {
        setStep(2);
      } else if (formErrors.agreements) {
        setStep(3);
      }
      toast.error("Please complete all required fields", {
        description: "Review the highlighted fields before submitting.",
      });
    },
  );

  const onPrimaryAction = useCallback(
    (event?: React.SyntheticEvent) => {
      event?.preventDefault();
      if (step < stepMeta.length - 1) {
        void goNext();
        return;
      }
      void submitRegistration();
    },
    [goNext, step, submitRegistration],
  );

  if (contextQuery.isPending) {
    return <WizardSkeleton />;
  }
  if (contextQuery.isError || !reservation || !guest || !property || !room) {
    return (
      <ContextLoadError
        error={contextQuery.error}
        onRetry={() => void contextQuery.refetch()}
      />
    );
  }

  const alreadySubmitted = ["submitted", "under_review", "approved"].includes(
    reservation.registrationStatus,
  );

  if (submitted || alreadySubmitted) {
    const displayedReservation =
      submitted && !alreadySubmitted
        ? { ...reservation, registrationStatus: "submitted" as const }
        : reservation;
    return (
      <GuestContainer padding={false} className="py-10 sm:py-14">
        <SubmissionConfirmation
          data={data}
          reservation={displayedReservation}
          property={property}
          room={room}
          guestName={guest.fullName}
          email={values.primaryGuest?.email || guest.email}
        />
      </GuestContainer>
    );
  }

  if (!initialized) {
    return <WizardSkeleton />;
  }

  const meta = stepMeta[step];
  const identification =
    values.identification ?? emptyRegistrationValues().identification;

  return (
    <GuestContainer padding={false} className="py-8 sm:py-12">
      <GuestPageHeading
        breadcrumbs={[
          { label: "Self check-in", href: "/check-in" },
          { label: "Registration" },
        ]}
        eyebrow="Guest registration"
        title="Complete your pre-arrival form"
        description={
          <>
            {reservation.code} · {property.name}. Your progress is saved
            automatically on this device.
          </>
        }
      />

      {reservation.registrationStatus === "in_progress" &&
      existingRegistration?.reviewNote ? (
        <Alert tone="warning" className="mb-5 text-sm leading-6">
          <strong className="font-semibold text-ink">
            Staff requested changes.
          </strong>{" "}
          {existingRegistration.reviewNote}
        </Alert>
      ) : null}

      <Card className="mb-5 px-5 py-5 sm:px-7">
        <Stepper
          current={step}
          onSelect={(target) => {
            if (target < step) {
              setStep(target);
            }
          }}
        />
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <div className="border-b border-line px-5 py-5 sm:px-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-muted">
                  Step {step + 1} of {stepMeta.length}
                </p>
                <h2 className="mt-1 text-lg font-semibold tracking-[-0.02em] text-ink">
                  {meta.title}
                </h2>
                <p className="mt-1 text-xs leading-5 text-muted">
                  {meta.description}
                </p>
              </div>
              <button
                type="button"
                onClick={startOver}
                className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] text-muted transition-colors hover:bg-canvas hover:text-ink"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                Start over
              </button>
            </div>
          </div>

          <form
            onSubmit={onPrimaryAction}
            noValidate
            className="px-5 py-6 sm:px-7"
          >
            {step === 0 ? (
              <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                <Field
                  label="Full name"
                  htmlFor="pg-fullName"
                  required
                  error={errors.primaryGuest?.fullName?.message}
                  hint="As shown on your ID"
                  className="sm:col-span-2"
                >
                  <Input
                    id="pg-fullName"
                    placeholder="Juan Dela Cruz"
                    autoComplete="name"
                    invalid={Boolean(errors.primaryGuest?.fullName)}
                    {...register("primaryGuest.fullName")}
                  />
                </Field>
                <Field
                  label="Email address"
                  htmlFor="pg-email"
                  required
                  error={errors.primaryGuest?.email?.message}
                >
                  <Input
                    id="pg-email"
                    type="email"
                    placeholder="juan@example.com"
                    autoComplete="email"
                    invalid={Boolean(errors.primaryGuest?.email)}
                    {...register("primaryGuest.email")}
                  />
                </Field>
                <Field
                  label="Mobile number"
                  htmlFor="pg-phone"
                  required
                  error={errors.primaryGuest?.phone?.message}
                  hint="Include country code"
                >
                  <Input
                    id="pg-phone"
                    type="tel"
                    placeholder="+63 917 000 1234"
                    autoComplete="tel"
                    invalid={Boolean(errors.primaryGuest?.phone)}
                    {...register("primaryGuest.phone")}
                  />
                </Field>
                <Field
                  label="Home address"
                  htmlFor="pg-address"
                  required
                  error={errors.primaryGuest?.address?.message}
                  className="sm:col-span-2"
                >
                  <Input
                    id="pg-address"
                    placeholder="Street address, barangay, building"
                    autoComplete="street-address"
                    invalid={Boolean(errors.primaryGuest?.address)}
                    {...register("primaryGuest.address")}
                  />
                </Field>
                <Field
                  label="City"
                  htmlFor="pg-city"
                  required
                  error={errors.primaryGuest?.city?.message}
                >
                  <Input
                    id="pg-city"
                    placeholder="Makati City"
                    autoComplete="address-level2"
                    invalid={Boolean(errors.primaryGuest?.city)}
                    {...register("primaryGuest.city")}
                  />
                </Field>
                <Field
                  label="Country"
                  htmlFor="pg-country"
                  required
                  error={errors.primaryGuest?.country?.message}
                >
                  <Input
                    id="pg-country"
                    placeholder="Philippines"
                    autoComplete="country-name"
                    invalid={Boolean(errors.primaryGuest?.country)}
                    {...register("primaryGuest.country")}
                  />
                </Field>
                <Field
                  label="Emergency contact"
                  htmlFor="pg-emergency"
                  required
                  error={errors.primaryGuest?.emergencyContact?.message}
                  hint="Someone we can call during your stay"
                  className="sm:col-span-2"
                >
                  <Input
                    id="pg-emergency"
                    type="tel"
                    placeholder="+63 917 000 0000"
                    invalid={Boolean(errors.primaryGuest?.emergencyContact)}
                    {...register("primaryGuest.emergencyContact")}
                  />
                </Field>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="space-y-4">
                {fields.length === 0 ? (
                  <div className="rounded-control border border-dashed border-line bg-canvas/40 px-5 py-8 text-center">
                    <UserPlus
                      className="mx-auto size-5 text-muted"
                      aria-hidden
                    />
                    <p className="mt-3 text-sm font-medium text-ink">
                      Travelling alone?
                    </p>
                    <p className="mt-1 text-xs leading-5 text-muted">
                      You can continue — an empty occupant list is valid.
                    </p>
                  </div>
                ) : null}
                {fields.map((field, index) => (
                  <div
                    key={field.id}
                    className="rounded-control border border-line bg-canvas/30 p-4"
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <p className="text-[13px] font-semibold text-ink">
                        Occupant {index + 1}
                      </p>
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-danger transition-colors hover:bg-danger/8"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                        Remove
                      </button>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        label="Full name"
                        htmlFor={`occ-${index}-name`}
                        required
                        error={errors.occupants?.[index]?.fullName?.message}
                      >
                        <Input
                          id={`occ-${index}-name`}
                          placeholder="Maria Santos"
                          invalid={Boolean(errors.occupants?.[index]?.fullName)}
                          {...register(`occupants.${index}.fullName`)}
                        />
                      </Field>
                      <Field
                        label="Relationship"
                        htmlFor={`occ-${index}-relationship`}
                        required
                        error={errors.occupants?.[index]?.relationship?.message}
                      >
                        <Input
                          id={`occ-${index}-relationship`}
                          placeholder="Partner, sibling, friend…"
                          invalid={Boolean(
                            errors.occupants?.[index]?.relationship,
                          )}
                          {...register(`occupants.${index}.relationship`)}
                        />
                      </Field>
                    </div>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    append({
                      id: `occ-${Date.now()}-${fields.length}`,
                      fullName: "",
                      relationship: "",
                    })
                  }
                >
                  <UserPlus className="size-3.5" aria-hidden />
                  Add an occupant
                </Button>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-5">
                {reattachIdNotice ? (
                  <Alert tone="warning">
                    Your draft was restored, but for privacy your ID file is not
                    saved in browser storage. Please re-attach your ID before
                    submitting.
                  </Alert>
                ) : null}
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field
                    label="Type of ID"
                    htmlFor="id-type"
                    required
                    error={errors.identification?.type?.message}
                  >
                    <Select
                      id="id-type"
                      placeholder="Select an ID type"
                      invalid={Boolean(errors.identification?.type)}
                      {...register("identification.type")}
                    >
                      {idTypes.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field
                    label="ID number"
                    htmlFor="id-number"
                    required
                    error={errors.identification?.number?.message}
                    hint="Stored securely and visible to staff during identity review"
                  >
                    <Input
                      id="id-number"
                      placeholder="Enter ID number"
                      invalid={Boolean(errors.identification?.number)}
                      {...register("identification.number")}
                    />
                  </Field>
                </div>
                <Field
                  label="Photo or scan of your ID"
                  required
                  error={errors.identification?.documentName?.message}
                >
                  <FileDropzone
                    value={identification.documentName}
                    onChange={(file) => {
                      setIdFile(file);
                      if (file) {
                        setReattachIdNotice(false);
                      }
                      setValue(
                        "identification.documentName",
                        file?.name ?? "",
                        {
                          shouldValidate: true,
                          shouldDirty: true,
                        },
                      );
                    }}
                  />
                </Field>
                <Field
                  label="Notes for staff (optional)"
                  htmlFor="id-notes"
                  error={errors.identification?.notes?.message}
                >
                  <Textarea
                    id="id-notes"
                    placeholder="Anything we should know about your ID?"
                    invalid={Boolean(errors.identification?.notes)}
                    {...register("identification.notes")}
                  />
                </Field>
                <Alert
                  tone="info"
                  title="Your ID stays private"
                  icon={<ShieldCheck className="size-4" aria-hidden />}
                >
                  Only assigned staff can review this document, and only to
                  verify your registration. It is never shared with other
                  guests.
                  {
                    " Your ID is uploaded securely for staff review when you submit."
                  }
                </Alert>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="space-y-4">
                {property.houseRules.length ? (
                  <div className="rounded-control border border-line bg-canvas/40 p-4">
                    <p className="text-xs font-semibold text-ink">
                      House rules at {property.name}
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs leading-5 text-muted">
                      {property.houseRules.map((rule) => (
                        <li key={rule}>• {rule}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {[
                  {
                    key: "houseRules" as const,
                    label: "I have read and accept the house rules.",
                    description:
                      "Including quiet hours, occupancy, and smoking policies.",
                  },
                  {
                    key: "propertyPolicies" as const,
                    label: "I accept the property policies.",
                    description:
                      "Covering check-in/out times, damages, and cancellations.",
                  },
                  {
                    key: "terms" as const,
                    label: "I agree to the terms of stay.",
                    description:
                      "I confirm the information in this form is accurate.",
                  },
                  {
                    key: "privacy" as const,
                    label: "I acknowledge the privacy notice.",
                    description:
                      "My details are processed only for this reservation.",
                  },
                ].map((item) => (
                  <div key={item.key}>
                    <Checkbox
                      id={`agreement-${item.key}`}
                      label={item.label}
                      description={item.description}
                      {...register(`agreements.${item.key}`)}
                    />
                    {errors.agreements?.[item.key]?.message ? (
                      <p role="alert" className="mt-1 pl-6 text-xs text-danger">
                        {errors.agreements[item.key]?.message}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {step === 4 ? (
              <div className="space-y-5">
                <ReviewSection title="Primary guest" onEdit={() => setStep(0)}>
                  <ReviewRow
                    label="Full name"
                    value={values.primaryGuest?.fullName ?? ""}
                    onEdit={() => setStep(0)}
                  />
                  <ReviewRow
                    label="Email"
                    value={values.primaryGuest?.email ?? ""}
                    onEdit={() => setStep(0)}
                  />
                  <ReviewRow
                    label="Mobile"
                    value={values.primaryGuest?.phone ?? ""}
                    onEdit={() => setStep(0)}
                  />
                  <ReviewRow
                    label="Address"
                    value={`${values.primaryGuest?.address ?? ""}, ${values.primaryGuest?.city ?? ""}, ${values.primaryGuest?.country ?? ""}`}
                    onEdit={() => setStep(0)}
                  />
                  <ReviewRow
                    label="Emergency contact"
                    value={values.primaryGuest?.emergencyContact ?? ""}
                    onEdit={() => setStep(0)}
                  />
                </ReviewSection>

                <ReviewSection title="Occupants" onEdit={() => setStep(1)}>
                  {values.occupants?.length ? (
                    values.occupants.map((occupant) => (
                      <ReviewRow
                        key={occupant.id}
                        label={occupant.relationship}
                        value={occupant.fullName}
                        onEdit={() => setStep(1)}
                      />
                    ))
                  ) : (
                    <p className="py-3 text-xs text-muted">
                      No additional occupants.
                    </p>
                  )}
                </ReviewSection>

                <ReviewSection title="Identification" onEdit={() => setStep(2)}>
                  <ReviewRow
                    label="ID type"
                    value={identification.type}
                    onEdit={() => setStep(2)}
                  />
                  <ReviewRow
                    label="ID number"
                    value={identification.number}
                    onEdit={() => setStep(2)}
                  />
                  <ReviewRow
                    label="Document"
                    value={identification.documentName}
                    onEdit={() => setStep(2)}
                  />
                </ReviewSection>

                <Alert
                  tone="warning"
                  icon={<FileCheck2 className="size-4" aria-hidden />}
                >
                  By submitting, you confirm all agreements from the previous
                  step and that the information above is accurate. Submission
                  does <strong className="font-semibold text-ink">not</strong>{" "}
                  check you in.
                </Alert>
              </div>
            ) : null}

            <div className="mt-7 flex items-center justify-between gap-3 border-t border-line pt-5">
              {step > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setStep((current) => current - 1)}
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  Back
                </Button>
              ) : (
                <span className="text-[11px] text-muted">
                  <ShieldCheck
                    className="mr-1 inline size-3.5 text-success"
                    aria-hidden
                  />
                  Secure draft
                </span>
              )}
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={isSubmitting}
                onClick={onPrimaryAction}
              >
                {step < stepMeta.length - 1
                  ? "Continue"
                  : isSubmitting
                    ? "Submitting…"
                    : "Submit registration"}
                {!isSubmitting ? (
                  <ArrowRight className="size-3.5" aria-hidden />
                ) : null}
              </Button>
            </div>
          </form>
        </Card>

        <div className="flex flex-col gap-5">
          <StaySummary
            reservation={reservation}
            property={property}
            room={room}
            guestName={guest.fullName}
            compact
          />
          <AccessStatus
            data={data}
            reservation={reservation}
            property={property}
          />
          <Card className="p-5">
            <div className="flex items-center gap-2 text-primary">
              <ShieldCheck className="size-4" aria-hidden />
              <h3 className="text-sm font-semibold text-ink">Need help?</h3>
            </div>
            <p className="mt-2 text-xs leading-6 text-muted">
              {property.managerName} is your property manager. Reach them at{" "}
              <span className="font-medium text-ink">
                {property.managerPhone}
              </span>{" "}
              if you cannot find your booking or need assistance on arrival.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge tone="neutral">Self check-in</Badge>
              <Badge tone="neutral">Manual access</Badge>
              <Badge tone="neutral">No smart lock</Badge>
            </div>
          </Card>
        </div>
      </div>

      <p className="mt-6 text-center text-[11px] text-muted">
        Protected by booking-token verification · UI validation never replaces
        server authorization
      </p>
    </GuestContainer>
  );
}
