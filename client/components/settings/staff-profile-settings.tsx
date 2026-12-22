"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import { useMounted } from "@/lib/use-mounted";
import {
  httpGetStaffProfile,
  httpUpsertStaffProfile,
} from "@/services/http/staff-profile-api";
import { zodResolver } from "@hookform/resolvers/zod";
import { UserRound } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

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
    queryFn: httpGetStaffProfile,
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
    // With no saved profile, start from the name on the sign-in account
    // instead of an empty form.
    const profile = profileQuery.data;
    const fromAccount = splitName(session?.user?.name);
    reset({
      firstName: profile?.firstName ?? fromAccount.firstName,
      lastName: profile?.lastName ?? fromAccount.lastName,
    });
  }, [profileQuery.data, profileQuery.isSuccess, reset, session?.user?.name]);

  if (!mounted || sessionPending || profileQuery.isPending) {
    return <PageSkeleton contentClassName="h-48" />;
  }

  if (!session?.user) {
    return (
      <Alert tone="info" className="mb-6">
        Sign in to save your staff profile for desk headers and workspace
        access.
      </Alert>
    );
  }

  const onSubmit = handleSubmit(async (values) => {
    try {
      await httpUpsertStaffProfile(values);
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
    <Card className="mb-6">
      <CardHeader className="flex flex-row items-center gap-2">
        <UserRound className="size-4 text-primary" aria-hidden />
        <CardTitle>Your staff profile</CardTitle>
      </CardHeader>
      <CardBody>
        {profileQuery.isError ? (
          <Alert tone="danger" className="mb-4">
            {userFacingError(
              profileQuery.error,
              "Unable to load your staff profile.",
            )}
          </Alert>
        ) : null}
        <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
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
          <div className="sm:col-span-2">
            <Button type="submit" disabled={isSubmitting || !isDirty}>
              {isSubmitting ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
