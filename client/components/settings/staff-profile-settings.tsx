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
import { isNeonAuthConfigured } from "@/lib/auth/config";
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
  email: z.email("Enter a valid email."),
});

type StaffProfileFormValues = z.infer<typeof staffProfileSchema>;

export function StaffProfileSettings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: session, isPending: sessionPending } = authClient.useSession();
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
      firstName: "",
      lastName: "",
      email: session?.user?.email ?? "",
    },
  });

  useEffect(() => {
    if (!profileQuery.isSuccess) {
      return;
    }
    const profile = profileQuery.data;
    reset({
      firstName: profile?.firstName ?? "",
      lastName: profile?.lastName ?? "",
      email: profile?.email ?? session?.user?.email ?? "",
    });
  }, [profileQuery.data, profileQuery.isSuccess, reset, session?.user?.email]);

  if (!isNeonAuthConfigured()) {
    return (
      <Alert tone="danger" className="mb-6">
        Neon Auth is not configured. Staff profile requires NEON_AUTH_* in
        client/.env.local.
      </Alert>
    );
  }

  if (sessionPending || profileQuery.isPending) {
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
            required
            error={errors.email?.message}
          >
            <Input
              id="staff-email"
              type="email"
              autoComplete="email"
              {...register("email")}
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
