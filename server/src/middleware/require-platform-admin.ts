import type { NextFunction, Request, Response } from "express";
import { isAdminAuthRequired } from "../admin-auth-config.js";
import { isPlatformAdminUser } from "../tenancy/platform-admin.js";

export function requirePlatformAdmin() {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!isAdminAuthRequired()) {
      next();
      return;
    }
    const userId = req.adminUser?.userId;
    if (!userId || !isPlatformAdminUser(userId)) {
      res.status(403).json({
        error: { message: "Platform administrator access is required." },
      });
      return;
    }
    next();
  };
}
