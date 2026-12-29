import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { errorMessage } from "../http-error.js";
import { asRecord } from "../lib/unknown.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import {
  changeOrganizationMemberRole,
  deleteOrganizationMemberInvite,
  inviteOrganizationMember,
  listOrganizationMembers,
  removeOrganizationMember,
  updateHostProfile,
} from "../tenancy/organization-members.js";
import { requireOrganizationMembership } from "../tenancy/membership.js";
import { requireOrganization } from "../tenancy/organization.js";
import { requireOrganizationRole } from "../tenancy/roles.js";

export const adminOrganizationMembersRouter = Router();

adminOrganizationMembersRouter.use(requireAdminAuth);
adminOrganizationMembersRouter.use(requireOrganization());
adminOrganizationMembersRouter.use(requireOrganizationMembership());

adminOrganizationMembersRouter.patch(
  "/profile",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const result = await updateHostProfile(
      req.organization!.id,
      asRecord(req.body),
    );
    switch (result.kind) {
      case "updated":
        return res.json({
          slug: result.slug,
          name: result.name,
          tagline: result.tagline,
        });
      case "not_found":
        return res.status(404).json(errorMessage("Host not found."));
      case "invalid_name":
        return res
          .status(400)
          .json(errorMessage("Host name must be at least 2 characters."));
      case "empty_patch":
        return res
          .status(400)
          .json(errorMessage("Provide a host name and/or tagline to update."));
    }
  }),
);

adminOrganizationMembersRouter.get(
  "/members",
  requireOrganizationRole("staff"),
  asyncRoute(async (req, res) => {
    const { members, pendingInvites } = await listOrganizationMembers(
      req.organization!.id,
    );
    return res.json({ members, pendingInvites });
  }),
);

adminOrganizationMembersRouter.post(
  "/members/invites",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const body = asRecord(req.body);
    const result = await inviteOrganizationMember({
      organizationId: req.organization!.id,
      actorRole: req.organizationMemberRole!,
      createdByUserId: req.adminUser!.userId,
      emailRaw: typeof body.email === "string" ? body.email : "",
      roleRaw: typeof body.role === "string" ? body.role : "staff",
    });
    switch (result.kind) {
      case "created":
        return res.status(201).json({ invite: result.invite });
      case "invalid_email":
        return res
          .status(400)
          .json(errorMessage("Enter a valid email address."));
      case "invalid_role":
        return res
          .status(400)
          .json(errorMessage("Choose owner, admin, or staff."));
      case "forbidden_role":
        return res
          .status(403)
          .json(errorMessage("You cannot assign that role."));
      case "already_member":
        return res
          .status(409)
          .json(errorMessage("That person is already on this team."));
      case "invite_pending":
        return res
          .status(409)
          .json(errorMessage("An invite is already pending for that email."));
    }
  }),
);

adminOrganizationMembersRouter.patch(
  "/members/:userId",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const body = asRecord(req.body);
    const result = await changeOrganizationMemberRole({
      organizationId: req.organization!.id,
      actorRole: req.organizationMemberRole!,
      targetUserId: String(req.params.userId ?? ""),
      roleRaw: typeof body.role === "string" ? body.role : "",
    });
    switch (result.kind) {
      case "updated":
        return res.json({ userId: result.userId, role: result.role });
      case "invalid_role":
        return res
          .status(400)
          .json(errorMessage("Choose owner, admin, or staff."));
      case "forbidden_role":
        return res
          .status(403)
          .json(errorMessage("You cannot assign that role."));
      case "not_found":
        return res.status(404).json(errorMessage("Team member not found."));
      case "forbidden_manage":
        return res
          .status(403)
          .json(
            errorMessage("You cannot manage a team member with that role."),
          );
      case "last_owner":
        return res
          .status(409)
          .json(errorMessage("This workspace must keep at least one owner."));
    }
  }),
);

adminOrganizationMembersRouter.delete(
  "/members/:userId",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const result = await removeOrganizationMember({
      organizationId: req.organization!.id,
      actorRole: req.organizationMemberRole!,
      actorUserId: req.adminUser!.userId,
      targetUserId: String(req.params.userId ?? ""),
    });
    switch (result.kind) {
      case "removed":
        return res.status(204).end();
      case "self_remove":
        return res
          .status(409)
          .json(errorMessage("You cannot remove yourself from the team."));
      case "not_found":
        return res.status(404).json(errorMessage("Team member not found."));
      case "forbidden_manage":
        return res
          .status(403)
          .json(
            errorMessage("You cannot manage a team member with that role."),
          );
      case "last_owner":
        return res
          .status(409)
          .json(errorMessage("This workspace must keep at least one owner."));
    }
  }),
);

adminOrganizationMembersRouter.delete(
  "/members/invites/:inviteId",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const result = await deleteOrganizationMemberInvite({
      organizationId: req.organization!.id,
      actorRole: req.organizationMemberRole!,
      inviteId: String(req.params.inviteId ?? ""),
    });
    switch (result.kind) {
      case "deleted":
        return res.status(204).end();
      case "not_found":
        return res.status(404).json(errorMessage("Invite not found."));
      case "forbidden_manage":
        return res
          .status(403)
          .json(
            errorMessage("You cannot manage a team member with that role."),
          );
    }
  }),
);
