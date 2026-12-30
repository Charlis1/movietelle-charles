"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import { useMounted } from "@/lib/use-mounted";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  fetchStaffProfile,
  saveStaffProfile,
} from "@/controllers/staff-profile-controller";

const staffProfileSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name."),
  lastName: z.string().trim().min(1, "Enter your last name."),
});

type StaffProfileFormValues = z.infer<typeof staffProfileSchema>;

function splitName(name: string | null | undefined): {
  firstName: string;
  lastName: string;
} {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { firstName: "", lastName: "" };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function StaffProfileSettings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const mounted = useMounted();
  const profileQuery = useQuery({
    queryKey: ["staff-profile"],
    queryFn: fetchStaffProfile,
    enabled: Boolean(session?.user),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<StaffProfileFormValues>({
    resolver: zodResolver(staffProfileSchema),
    mode: "onBlur",
    defaultValues: {
      firstName: splitName(session?.user?.name).firstName,
      lastName: splitName(session?.user?.name).lastName,
    },
  });

  useEffect(() => {
    if (!profileQuery.isSuccess) {
      return;
    }
    const profile = profileQuery.data;
    const fromAccount = splitName(session?.user?.name);
    reset({
      firstName: profile?.firstName ?? fromAccount.firstName,
      lastName: profile?.lastName ?? fromAccount.lastName,
    });
  }, [profileQuery.data, profileQuery.isSuccess, reset, session?.user?.name]);

  if (!mounted || sessionPending || profileQuery.isPending) {
    return (
      <section
        id="staff-profile"
        aria-busy="true"
        aria-label="Your staff profile"
        className="scroll-mt-20 px-6 py-7 sm:px-8"
      >
        <div className="max-w-2xl space-y-4">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Account
            </p>
            <h2 className="font-heading text-lg font-normal text-ink">
              Your staff profile
            </h2>
          </div>
          <div className="space-y-2.5 rounded-card border border-line bg-canvas/40 p-4 text-sm">
            <Skeleton as="div" className="block">
              Loading staff display name and account details.
            </Skeleton>
            <Skeleton as="div" className="block text-xs">
              First name, last name, and signed-in email address.
            </Skeleton>
          </div>
        </div>
      </section>
    );
  }

  if (!session?.user) {
    return (
      <section
        id="staff-profile"
        aria-label="Your staff profile"
        className="scroll-mt-20 px-6 py-7 sm:px-8"
      >
        <div className="max-w-2xl">
          <Alert tone="info">
            Sign in to save your staff profile for desk headers and workspace
            access.
          </Alert>
        </div>
      </section>
    );
  }

  const onSubmit = handleSubmit(async (values) => {
    try {
      await saveStaffProfile(values);
      await queryClient.invalidateQueries({ queryKey: ["staff-profile"] });
      toast.success("Staff profile saved", {
        description: "Your name appears in the admin header and menus.",
      });
    } catch (error) {
      toast.error("Could not save staff profile", {
        description: userFacingError(error, "Try again shortly."),
      });
    }
  });

  return (
    <section
      id="staff-profile"
      aria-labelledby="staff-profile-heading"
      className="scroll-mt-20 px-6 py-7 sm:px-8"
    >
      <div className="flex max-w-2xl flex-col gap-5">
        <div>
          <p className="mb-1 font-brand text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
            Account
          </p>
          <h2
            id="staff-profile-heading"
            className="font-heading text-xl font-normal text-ink"
          >
            Your staff profile
          </h2>
          <p className="mt-1 text-xs text-muted">
            Your display name appears in desk headers, menus, and audit logs.
          </p>
        </div>

        {profileQuery.isError ? (
          <Alert tone="danger">
            {userFacingError(
              profileQuery.error,
              "Unable to load your staff profile.",
            )}
          </Alert>
        ) : null}

        <form
          onSubmit={onSubmit}
          noValidate
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field
            label="First name"
            htmlFor="staff-first-name"
            required
            error={errors.firstName?.message}
          >
            <Input id="staff-first-name" {...register("firstName")} />
          </Field>
          <Field
            label="Last name"
            htmlFor="staff-last-name"
            required
            error={errors.lastName?.message}
          >
            <Input id="staff-last-name" {...register("lastName")} />
          </Field>
          <Field
            label="Work email"
            htmlFor="staff-email"
            className="sm:col-span-2"
            hint="Taken from your verified sign-in account and cannot be edited here."
          >
            <Input
              id="staff-email"
              type="email"
              autoComplete="email"
              readOnly
              value={profileQuery.data?.email ?? session.user.email ?? ""}
            />
          </Field>
          {session.user.id ? (
            <Field
              label="Account user ID"
              htmlFor="staff-user-id"
              className="sm:col-span-2"
              hint="Reference ID for workspace audits and PLATFORM_ADMIN_USER_IDS configuration."
            >
              <div className="flex items-center gap-2">
                <Input
                  id="staff-user-id"
                  readOnly
                  className="font-mono text-xs"
                  value={session.user.id}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 text-xs"
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(session.user.id)
                      .then(() => toast.success("User ID copied"))
                      .catch(() =>
                        toast.error("Could not copy user ID to clipboard"),
                      );
                  }}
                >
                  Copy
                </Button>
              </div>
            </Field>
          ) : null}
          <div className="flex items-center gap-2 pt-1 sm:col-span-2">
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={
                isSubmitting || (Boolean(profileQuery.data) && !isDirty)
              }
              className="text-xs"
            >
              {isSubmitting ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </form>
      </div>
    </section>
  );
}
