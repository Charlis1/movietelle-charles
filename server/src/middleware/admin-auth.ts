import type { NextFunction, Request, Response } from "express";
import { isAdminAuthRequired } from "../admin-auth-config.js";
import {
  tryVerifyAdminBearer,
  verifyAdminBearer,
  type VerifiedAdminUser,
} from "./verify-admin-bearer.js";

declare global {
  namespace Express {
    interface Request {
      adminUser?: VerifiedAdminUser;
    }
  }
}

export async function requireAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!isAdminAuthRequired()) {
    const admin = await tryVerifyAdminBearer(req);
    if (admin) {
      req.adminUser = admin;
    }
    next();
    return;
  }

  const admin = await verifyAdminBearer(req, res);
  if (!admin) {
    return;
  }
  req.adminUser = admin;
  next();
}
