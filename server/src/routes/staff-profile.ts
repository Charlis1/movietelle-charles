import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import { verifyAdminBearer } from "../middleware/verify-admin-bearer.js";

export const staffProfileRouter = Router();

function errorMessage(message: string) {
  return { error: { message } };
}

type StaffProfilePayload = {
  firstName: string;
  lastName: string;
  email: string;
};

function asProfilePayload(
  row: { payload: StaffProfilePayload } | undefined,
): StaffProfilePayload | null {
  if (!row?.payload) {
    return null;
  }
  const { firstName, lastName, email } = row.payload;
  if (
    typeof firstName !== "string" ||
    typeof lastName !== "string" ||
    typeof email !== "string"
  ) {
    return null;
  }
  return { firstName, lastName, email };
}

staffProfileRouter.get(
  "/",
  asyncRoute(async (req, res) => {
    const admin = await verifyAdminBearer(req, res);
    if (!admin) {
      return;
    }
    const result = await pool.query<{ payload: StaffProfilePayload }>(
      `SELECT payload FROM staff_profiles WHERE user_id = $1`,
      [admin.userId],
    );
    const profile = asProfilePayload(result.rows[0]);
    if (!profile) {
      res.status(404).json(errorMessage("Staff profile not found."));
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
    const body = req.body as Record<string, unknown>;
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

    const payload: StaffProfilePayload = { firstName, lastName, email };
    // node-postgres sends parameters untyped, and jsonb_build_object accepts
    // any type, so Postgres cannot infer them: each one needs a ::text cast.
    await pool.query(
      `INSERT INTO staff_profiles (user_id, payload)
       VALUES ($1, jsonb_build_object(
         'firstName', $2::text, 'lastName', $3::text, 'email', $4::text
       ))
       ON CONFLICT (user_id) DO UPDATE SET payload =
         jsonb_build_object(
           'firstName', $2::text,
           'lastName', $3::text,
           'email', CASE WHEN $4::text = ''
             THEN COALESCE(staff_profiles.payload->>'email', '')
             ELSE $4::text END
         )`,
      [admin.userId, firstName, lastName, email],
    );

    res.json({ userId: admin.userId, ...payload });
  }),
);
