import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { errorMessage } from "../http-error.js";
import { verifyAdminBearer } from "../middleware/verify-admin-bearer.js";
import {
  getStaffProfile,
  upsertStaffProfile,
} from "../staff/staff-profile-store.js";
import { asRecord } from "../lib/unknown.js";

export const staffProfileRouter = Router();

staffProfileRouter.get(
  "/",
  asyncRoute(async (req, res) => {
    const admin = await verifyAdminBearer(req, res);
    if (!admin) {
      return;
    }
    const profile = await getStaffProfile(admin.userId);
    if (!profile) {
      res.status(204).end();
      return;
    }
    res.json({ userId: admin.userId, ...profile });
  }),
);

staffProfileRouter.put(
  "/",
  asyncRoute(async (req, res) => {
    const admin = await verifyAdminBearer(req, res);
    if (!admin) {
      return;
    }
    const body = asRecord(req.body);
    const firstName =
      typeof body.firstName === "string" ? body.firstName.trim() : "";
    const lastName =
      typeof body.lastName === "string" ? body.lastName.trim() : "";
    // Never trust a client-supplied email: it is displayed and used for
    // invite duplicate checks, so it only ever comes from the verified JWT.
    // A missing claim must not block saving the name; keep any stored email.
    const email = admin.email?.trim() ?? "";

    if (!firstName || !lastName) {
      res.status(400).json(errorMessage("First and last name are required."));
      return;
    }

    const payload = { firstName, lastName, email };
    const saved = await upsertStaffProfile({ userId: admin.userId, payload });

    res.json({ userId: admin.userId, ...saved });
  }),
);
