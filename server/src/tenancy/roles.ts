import type { NextFunction, Request, Response } from "express";
import { isPlatformAdminUser } from "./platform-admin.js";
import type { OrganizationMemberRole } from "./membership.js";

const ROLE_RANK: Record<OrganizationMemberRole, number> = {
  staff: 1,
  admin: 2,
  owner: 3,
};

export function roleMeetsMinimum(
  actual: OrganizationMemberRole,
  minimum: OrganizationMemberRole,
): boolean {
  return ROLE_RANK[actual] >= ROLE_RANK[minimum];
}

export function requireOrganizationRole(minimum: OrganizationMemberRole) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const admin = req.adminUser;
    if (admin && isPlatformAdminUser(admin.userId)) {
      next();
      return;
    }

    const role = req.organizationMemberRole;
    if (!role) {
      res.status(403).json({
        error: { message: "Organization membership is required." },
      });
      return;
    }

    if (!roleMeetsMinimum(role, minimum)) {
      res.status(403).json({
        error: {
          message: `This action requires ${minimum} access or higher.`,
        },
      });
      return;
    }

    next();
  };
}
