import type { NextFunction, Request, Response } from "express";
import {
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
  const admin = await verifyAdminBearer(req, res);
  if (!admin) {
    return;
  }
  req.adminUser = admin;
  next();
}
