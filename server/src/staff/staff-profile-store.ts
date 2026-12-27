import { pool } from "../db.js";

export type StaffProfilePayload = {
  firstName: string;
  lastName: string;
  email: string;
};

export async function getStaffProfile(
  userId: string,
): Promise<StaffProfilePayload | null> {
  const result = await pool.query<{ payload: StaffProfilePayload }>(
    `SELECT payload FROM staff_profiles WHERE user_id = $1`,
    [userId],
  );
  const row = result.rows[0];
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

export async function upsertStaffProfile(input: {
  userId: string;
  payload: StaffProfilePayload;
}): Promise<void> {
  const { firstName, lastName, email } = input.payload;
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
    [input.userId, firstName, lastName, email],
  );
}
