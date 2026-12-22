"use client";

import { useOrganizationScope } from "@/components/providers/organization-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ListErrorState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { PageSkeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { userFacingError } from "@/lib/api-error";
import { authClient } from "@/lib/auth/client";
import { httpListHostMemberships } from "@/services/http/memberships-api";
import {
  httpGetHostOrganizationTeam,
  httpInviteHostOrganizationMember,
  httpPatchHostOrganizationProfile,
  httpRemoveHostOrganizationMember,
  httpRevokeHostOrganizationInvite,
  httpUpdateHostOrganizationMemberRole,
  type OrganizationMemberRole,
} from "@/services/http/organization-members-api";
import { httpGetHostListingSummary } from "@/services/http/organization-listing-api";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, Mail, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters."),
  tagline: z.string().trim().max(240, "Keep the tagline under 240 characters."),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const inviteSchema = z.object({
  email: z.email("Enter a valid email."),
  role: z.enum(["staff", "admin", "owner"]),
});

type InviteFormValues = z.infer<typeof inviteSchema>;

function roleBadgeTone(role: OrganizationMemberRole) {
  if (role === "owner") {
    return "success" as const;
  }
  if (role === "admin") {
    return "primary" as const;
  }
  return "neutral" as const;
}

function memberLabel(member: {
  displayName: string | null;
  email: string | null;
  userId: string;
}) {
  if (member.displayName) {
    return member.displayName;
  }
  if (member.email) {
    return member.email;
  }
  return `User ${member.userId.slice(0, 8)}…`;
}

function HostProfileCard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { publicBasePath, hostSlug } = useOrganizationScope();

  const listingQuery = useQuery({
    queryKey: ["host-listing-summary", hostSlug],
    queryFn: httpGetHostListingSummary,
  });

  const membershipsQuery = useQuery({
    queryKey: ["host-memberships"],
    queryFn: httpListHostMemberships,
  });

  const canEdit =
    membershipsQuery.data?.find((entry) => entry.slug === hostSlug)?.role ===
      "owner" ||
    membershipsQuery.data?.find((entry) => entry.slug === hostSlug)?.role ===
      "admin";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    mode: "onBlur",
    defaultValues: { name: "", tagline: "" },
  });

  useEffect(() => {
    if (listingQuery.data) {
      reset({
        name: listingQuery.data.name,
        tagline: listingQuery.data.tagline ?? "",
      });
    }
  }, [listingQuery.data, reset]);

  const saveProfile = useMutation({
    mutationFn: httpPatchHostOrganizationProfile,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["host-listing-summary", hostSlug],
      });
      await queryClient.invalidateQueries({ queryKey: ["host-memberships"] });
      toast.success("Host profile saved", {
        description: "Your storefront name and tagline were updated.",
      });
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await saveProfile.mutateAsync(values);
      reset({
        name: result.name,
        tagline: result.tagline,
      });
    } catch (error) {
      toast.error("Could not save host profile", {
        description: userFacingError(error, "Check the form and try again."),
      });
    }
  });

  if (listingQuery.isPending || membershipsQuery.isPending) {
    return (
      <Card>
        <CardBody>
          <PageSkeleton />
        </CardBody>
      </Card>
    );
  }

  if (listingQuery.isError) {
    return (
      <ListErrorState
        title="Host profile unavailable"
        error={listingQuery.error}
        fallbackDescription="Sign in with host access to edit your marketplace profile."
        onRetry={() => void listingQuery.refetch()}
      />
    );
  }

  const storefrontHref =
    publicBasePath.length > 0
      ? publicBasePath
      : hostSlug
        ? `/hosts/${encodeURIComponent(hostSlug)}`
        : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="size-4 text-primary" aria-hidden />
          Host brand
        </CardTitle>
        <Badge tone="neutral">Marketplace &amp; storefront</Badge>
      </CardHeader>
      <CardBody className="flex flex-col gap-4">
        {!canEdit ? (
          <Alert tone="info">
            Only owners and admins can edit the host brand. Ask an owner if you
            need changes.
          </Alert>
        ) : null}
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <Field
            label="Host name"
            htmlFor="host-profile-name"
            required
            error={errors.name?.message}
            hint="Shown on Explore, your storefront, and booking confirmations."
          >
            <Input
              id="host-profile-name"
              invalid={Boolean(errors.name)}
              disabled={!canEdit}
              {...register("name")}
            />
          </Field>
          <Field
            label="Tagline"
            htmlFor="host-profile-tagline"
            error={errors.tagline?.message}
            hint="Optional short description for your public host page."
          >
            <Textarea
              id="host-profile-tagline"
              rows={2}
              invalid={Boolean(errors.tagline)}
              disabled={!canEdit}
              {...register("tagline")}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-muted">
              Public URL slug:{" "}
              <span className="font-medium text-ink">
                @{listingQuery.data.slug}
              </span>
            </p>
            {storefrontHref ? (
              <Link
                href={storefrontHref}
                className="text-xs font-medium text-primary hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open storefront
              </Link>
            ) : null}
          </div>
          {canEdit ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!isDirty || isSubmitting}
                onClick={() =>
                  reset({
                    name: listingQuery.data.name,
                    tagline: listingQuery.data.tagline ?? "",
                  })
                }
              >
                Reset
              </Button>
              <Button
                type="submit"
                size="sm"
                loading={isSubmitting || saveProfile.isPending}
                disabled={!isDirty}
              >
                Save host profile
              </Button>
            </div>
          ) : null}
        </form>
      </CardBody>
    </Card>
  );
}

function HostTeamCard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { hostSlug } = useOrganizationScope();
  const { data: session } = authClient.useSession();
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);

  const teamQuery = useQuery({
    queryKey: ["host-organization-team", hostSlug],
    queryFn: httpGetHostOrganizationTeam,
  });

  const membershipsQuery = useQuery({
    queryKey: ["host-memberships"],
    queryFn: httpListHostMemberships,
  });

  const myMembership = membershipsQuery.data?.find(
    (entry) => entry.slug === hostSlug,
  );
  const myRole = myMembership?.role as OrganizationMemberRole | undefined;
  const canManageTeam = myRole === "owner" || myRole === "admin";
  const canAssignOwner = myRole === "owner";

  const inviteForm = useForm<InviteFormValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: "", role: "staff" },
  });

  const invalidateTeam = async () => {
    await queryClient.invalidateQueries({
      queryKey: ["host-organization-team", hostSlug],
    });
  };

  const inviteMutation = useMutation({
    mutationFn: httpInviteHostOrganizationMember,
    onSuccess: async () => {
      inviteForm.reset({ email: "", role: "staff" });
      await invalidateTeam();
      toast.success("Invite sent", {
        description:
          "They will join this workspace after signing in with that email.",
      });
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({
      userId,
      role,
    }: {
      userId: string;
      role: OrganizationMemberRole;
    }) => httpUpdateHostOrganizationMemberRole(userId, role),
    onSuccess: async () => {
      await invalidateTeam();
      toast.success("Role updated");
    },
  });

  const removeMutation = useMutation({
    mutationFn: httpRemoveHostOrganizationMember,
    onSuccess: async () => {
      setRemovingUserId(null);
      await invalidateTeam();
      toast.success("Team member removed");
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: httpRevokeHostOrganizationInvite,
    onSuccess: async () => {
      await invalidateTeam();
      toast.success("Invite cancelled");
    },
  });

  const roleOptions = useMemo(() => {
    const options: OrganizationMemberRole[] = ["staff", "admin"];
    if (canAssignOwner) {
      options.push("owner");
    }
    return options;
  }, [canAssignOwner]);

  const onInvite = inviteForm.handleSubmit(async (values) => {
    try {
      await inviteMutation.mutateAsync(values);
    } catch (error) {
      toast.error("Could not send invite", {
        description: userFacingError(error, "Check the email and try again."),
      });
    }
  });

  if (teamQuery.isPending || membershipsQuery.isPending) {
    return (
      <Card>
        <CardBody>
          <PageSkeleton />
        </CardBody>
      </Card>
    );
  }

  if (teamQuery.isError) {
    return (
      <ListErrorState
        title="Team list unavailable"
        error={teamQuery.error}
        fallbackDescription="You need staff access or higher to view teammates."
        onRetry={() => void teamQuery.refetch()}
      />
    );
  }

  const { members, pendingInvites } = teamQuery.data;
  const sessionUser = session?.user as
    | { id?: string; email?: string }
    | undefined;
  const sessionUserId = sessionUser?.id;
  const sessionEmail = sessionUser?.email?.trim().toLowerCase() ?? "";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="size-4 text-primary" aria-hidden />
          Team access
        </CardTitle>
        <Badge tone="neutral">Host workspace</Badge>
      </CardHeader>
      <CardBody className="flex flex-col gap-5">
        <p className="text-sm text-muted">
          Invite colleagues to operate reservations, rooms, and check-in for
          this host. Invites attach when someone signs in with the invited
          email.
        </p>

        {canManageTeam ? (
          <form
            onSubmit={onInvite}
            noValidate
            className="grid gap-3 rounded-control border border-line/80 bg-canvas/40 p-4 sm:grid-cols-[1fr_auto_auto]"
          >
            <Field
              label="Email"
              htmlFor="team-invite-email"
              required
              error={inviteForm.formState.errors.email?.message}
            >
              <Input
                id="team-invite-email"
                type="email"
                autoComplete="email"
                invalid={Boolean(inviteForm.formState.errors.email)}
                {...inviteForm.register("email")}
              />
            </Field>
            <Field
              label="Role"
              htmlFor="team-invite-role"
              required
              error={inviteForm.formState.errors.role?.message}
            >
              <Select id="team-invite-role" {...inviteForm.register("role")}>
                {roleOptions.map((role) => (
                  <option key={role} value={role}>
                    {role.charAt(0).toUpperCase() + role.slice(1)}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex items-end">
              <Button
                type="submit"
                size="sm"
                loading={inviteMutation.isPending}
                className="w-full sm:w-auto"
              >
                <Mail className="size-3.5" aria-hidden />
                Send invite
              </Button>
            </div>
          </form>
        ) : (
          <Alert tone="info">
            Only owners and admins can invite teammates or change roles.
          </Alert>
        )}

        {members.length === 0 ? (
          <EmptyState
            title="No teammates yet"
            description="Invite staff or co-owners to share this desk."
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {members.map((member) => {
              const isSelf =
                (sessionUserId && member.userId === sessionUserId) ||
                (sessionEmail.length > 0 &&
                  member.email?.trim().toLowerCase() === sessionEmail);
              const showRoleSelect =
                canManageTeam && !isSelf && member.role !== "owner"
                  ? true
                  : canManageTeam &&
                    !isSelf &&
                    member.role === "owner" &&
                    canAssignOwner;
              return (
                <li
                  key={member.userId}
                  className="flex flex-col gap-3 rounded-control border border-line/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      {memberLabel(member)}
                      {isSelf ? (
                        <span className="ml-2 text-xs font-normal text-muted">
                          (you)
                        </span>
                      ) : null}
                    </p>
                    {member.email ? (
                      <p className="text-xs text-muted">{member.email}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {showRoleSelect ? (
                      <Select
                        aria-label={`Role for ${memberLabel(member)}`}
                        value={member.role}
                        onChange={(event) => {
                          const role = event.target
                            .value as OrganizationMemberRole;
                          roleMutation.mutate(
                            { userId: member.userId, role },
                            {
                              onError: (error) => {
                                toast.error("Could not update role", {
                                  description: userFacingError(
                                    error,
                                    "Try again.",
                                  ),
                                });
                              },
                            },
                          );
                        }}
                      >
                        {roleOptions.map((role) => (
                          <option key={role} value={role}>
                            {role.charAt(0).toUpperCase() + role.slice(1)}
                          </option>
                        ))}
                        {member.role === "owner" && !canAssignOwner ? (
                          <option value="owner">Owner</option>
                        ) : null}
                      </Select>
                    ) : (
                      <Badge tone={roleBadgeTone(member.role)}>
                        {member.role}
                      </Badge>
                    )}
                    {canManageTeam && !isSelf ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        loading={
                          removingUserId === member.userId &&
                          removeMutation.isPending
                        }
                        onClick={() => {
                          setRemovingUserId(member.userId);
                          removeMutation.mutate(member.userId, {
                            onError: (error) => {
                              setRemovingUserId(null);
                              toast.error("Could not remove member", {
                                description: userFacingError(
                                  error,
                                  "Try again.",
                                ),
                              });
                            },
                          });
                        }}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {pendingInvites.length > 0 ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Pending invites
            </p>
            <ul className="flex flex-col gap-2">
              {pendingInvites.map((invite) => (
                <li
                  key={invite.id}
                  className="flex flex-col gap-2 rounded-control border border-dashed border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm text-ink">{invite.email}</p>
                    <p className="text-xs text-muted">
                      {invite.role} · waiting for sign-in
                    </p>
                  </div>
                  {canManageTeam ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={revokeInviteMutation.isPending}
                      onClick={() =>
                        revokeInviteMutation.mutate(invite.id, {
                          onError: (error) => {
                            toast.error("Could not cancel invite", {
                              description: userFacingError(error, "Try again."),
                            });
                          },
                        })
                      }
                    >
                      Cancel
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

export function HostOrganizationSettings() {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <HostProfileCard />
      <HostTeamCard />
    </div>
  );
}
