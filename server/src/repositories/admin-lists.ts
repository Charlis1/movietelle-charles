import { pool } from "../db.js";

export type GuestListInput = {
  offset: number;
  pageSize: number;
  query: string;
  propertyId: string;
  idStatus: string;
  organizationId: string;
};

export type PaymentListInput = {
  offset: number;
  pageSize: number;
  query: string;
  propertyId: string;
  status: string;
  method: string;
  organizationId: string;
};

export type ReservationListInput = {
  offset: number;
  pageSize: number;
  query: string;
  propertyId: string;
  status: string;
  today: string;
  organizationId: string;
};

export type GuestListRows = {
  rows: Array<{
    guest_payload: Record<string, unknown>;
    reservation_count: string;
    active_count: string;
    completed_count: string;
    total_spend: string;
    last_stay: string | null;
  }>;
  total: number;
};

export type PaymentListRows = {
  rows: Array<{
    payment_payload: Record<string, unknown>;
    reservation_payload: Record<string, unknown> | null;
    guest_payload: Record<string, unknown> | null;
    property_payload: Record<string, unknown> | null;
  }>;
  total: number;
};

export type ReservationListRows = {
  rows: Array<{
    reservation_payload: Record<string, unknown>;
    guest_payload: Record<string, unknown>;
    property_payload: Record<string, unknown>;
    room_payload: Record<string, unknown>;
    registration_payload: Record<string, unknown> | null;
  }>;
  total: number;
};

function clampOffset(offset: number, total: number, pageSize: number): number {
  if (total <= 0) {
    return 0;
  }
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const maxOffset = (totalPages - 1) * pageSize;
  return Math.min(Math.max(0, offset), maxOffset);
}

export async function fetchGuestList(
  input: GuestListInput,
): Promise<GuestListRows> {
  const params: unknown[] = [input.organizationId];
  const where: string[] = ["g.organization_id = $1"];

  const scopedProperty = input.propertyId !== "all";
  const propertyParam = scopedProperty ? params.push(input.propertyId) : null;

  const joins = scopedProperty
    ? `JOIN reservations r ON r.guest_id = g.id AND r.property_id = $${propertyParam}
       JOIN properties p ON p.id = r.property_id AND p.organization_id = $1`
    : `LEFT JOIN reservations r ON r.guest_id = g.id
       LEFT JOIN properties p ON p.id = r.property_id AND p.organization_id = $1`;

  const verifiedSql = `(
    NULLIF(btrim(COALESCE(g.payload->>'idType', '')), '') IS NOT NULL
    AND NULLIF(btrim(COALESCE(g.payload->>'idNumber', '')), '') IS NOT NULL
    AND NULLIF(btrim(COALESCE(g.payload->>'idSubmittedAt', '')), '') IS NOT NULL
  )`;

  if (input.idStatus === "verified") {
    where.push(verifiedSql);
  } else if (input.idStatus === "pending") {
    where.push(`NOT ${verifiedSql}`);
  }

  if (input.query) {
    const pattern = `%${input.query}%`;
    params.push(pattern);
    const i = params.length;
    where.push(`(
      g.payload->>'fullName' ILIKE $${i}
      OR g.payload->>'email' ILIKE $${i}
      OR g.payload->>'phone' ILIKE $${i}
      OR g.payload->>'city' ILIKE $${i}
      OR g.payload->>'country' ILIKE $${i}
      OR COALESCE(g.payload->>'tags', '') ILIKE $${i}
    )`);
  }

  const base = `
    FROM guests g
    ${joins}
    WHERE ${where.join(" AND ")}
  `;

  const countResult = await pool.query<{ count: string }>(
    `SELECT COUNT(DISTINCT g.id)::text AS count
     ${base}`,
    params,
  );
  const total = Number(countResult.rows[0]?.count ?? 0);
  const safeOffset = clampOffset(input.offset, total, input.pageSize);

  const listParams = [...params, input.pageSize, safeOffset];
  const limitIndex = listParams.length - 1;
  const offsetIndex = listParams.length;

  const rows = await pool.query<{
    guest_payload: Record<string, unknown>;
    reservation_count: string;
    active_count: string;
    completed_count: string;
    total_spend: string;
    last_stay: string | null;
  }>(
    `SELECT
       g.payload AS guest_payload,
       COUNT(DISTINCT r.id)::text AS reservation_count,
       COUNT(DISTINCT r.id) FILTER (
         WHERE r.id IS NOT NULL
           AND r.operational_status NOT IN ('checked_out', 'cancelled', 'expired')
       )::text AS active_count,
       COUNT(DISTINCT r.id) FILTER (
         WHERE r.operational_status = 'checked_out'
       )::text AS completed_count,
       COALESCE((
         SELECT SUM(
           GREATEST(
             0,
             CASE WHEN COALESCE(pay.payload->>'amount', '') ~ '^[0-9]+(\\.[0-9]+)?$'
               THEN (pay.payload->>'amount')::numeric ELSE 0 END
             - CASE WHEN COALESCE(pay.payload->>'refundedAmount', '') ~ '^[0-9]+(\\.[0-9]+)?$'
               THEN (pay.payload->>'refundedAmount')::numeric ELSE 0 END
           )
         )
         FROM payments pay
         JOIN reservations r2 ON r2.id = pay.reservation_id
         JOIN properties p2 ON p2.id = r2.property_id AND p2.organization_id = $1
         WHERE r2.guest_id = g.id
           AND pay.payload->>'status' IN ('paid', 'partial')
           ${scopedProperty ? `AND r2.property_id = $${propertyParam}` : ""}
       ), 0)::text AS total_spend,
       to_char(MAX(r.check_in) AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD"T"HH24:MI') AS last_stay
     ${base}
     GROUP BY g.id, g.payload
     ORDER BY g.payload->>'fullName' ASC, g.id ASC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    listParams,
  );

  return { rows: rows.rows, total };
}

export async function fetchPaymentList(
  input: PaymentListInput,
): Promise<PaymentListRows> {
  const params: unknown[] = [input.organizationId];
  const clauses: string[] = ["p.organization_id = $1"];

  if (input.status && input.status !== "all") {
    params.push(input.status);
    clauses.push(`pay.payload->>'status' = $${params.length}`);
  }

  if (input.method && input.method !== "all") {
    params.push(input.method);
    clauses.push(`pay.payload->>'method' = $${params.length}`);
  }

  if (input.propertyId !== "all") {
    params.push(input.propertyId);
    clauses.push(`r.property_id = $${params.length}`);
  }

  if (input.query) {
    const pattern = `%${input.query}%`;
    params.push(pattern);
    const i = params.length;
    clauses.push(`(
      pay.payload->>'reference' ILIKE $${i}
      OR r.payload->>'code' ILIKE $${i}
      OR g.payload->>'fullName' ILIKE $${i}
      OR g.payload->>'email' ILIKE $${i}
      OR p.payload->>'name' ILIKE $${i}
      OR pay.payload->>'method' ILIKE $${i}
    )`);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

  const countResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM payments pay
     LEFT JOIN reservations r ON r.id = pay.reservation_id
     LEFT JOIN properties p ON p.id = r.property_id
     LEFT JOIN guests g ON g.id = r.guest_id
       AND g.organization_id = p.organization_id
     ${whereSql}`,
    params,
  );
  const total = Number(countResult.rows[0]?.count ?? 0);
  const safeOffset = clampOffset(input.offset, total, input.pageSize);

  const listParams = [...params, input.pageSize, safeOffset];
  const limitIndex = listParams.length - 1;
  const offsetIndex = listParams.length;

  const rows = await pool.query<{
    payment_payload: Record<string, unknown>;
    reservation_payload: Record<string, unknown> | null;
    guest_payload: Record<string, unknown> | null;
    property_payload: Record<string, unknown> | null;
  }>(
    `SELECT
       pay.payload AS payment_payload,
       r.payload AS reservation_payload,
       g.payload AS guest_payload,
       p.payload AS property_payload
     FROM payments pay
     LEFT JOIN reservations r ON r.id = pay.reservation_id
     LEFT JOIN properties p ON p.id = r.property_id
     LEFT JOIN guests g ON g.id = r.guest_id
       AND g.organization_id = p.organization_id
     ${whereSql}
     ORDER BY pay.payload->>'paidAt' DESC NULLS LAST, pay.id DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    listParams,
  );

  return { rows: rows.rows, total };
}

export async function fetchReservationList(
  input: ReservationListInput,
): Promise<ReservationListRows> {
  const params: unknown[] = [input.organizationId];
  const clauses: string[] = ["p.organization_id = $1"];

  if (input.status === "attention") {
    clauses.push(
      `r.operational_status IN ('in_progress', 'submitted', 'under_review')`,
    );
  } else if (input.status === "upcoming") {
    params.push(input.today);
    clauses.push(
      `r.operational_status IN ('not_started', 'in_progress', 'submitted', 'under_review', 'ready_for_arrival') AND (r.check_out AT TIME ZONE 'Asia/Manila')::date >= $${params.length}::date`,
    );
  } else if (input.status === "in_house") {
    clauses.push(`r.operational_status = 'checked_in'`);
  } else if (input.status === "completed") {
    clauses.push(`r.operational_status = 'checked_out'`);
  }

  if (input.query) {
    const pattern = `%${input.query}%`;
    params.push(pattern);
    const i = params.length;
    clauses.push(`(
      r.payload->>'code' ILIKE $${i}
      OR r.token ILIKE $${i}
      OR g.payload->>'fullName' ILIKE $${i}
      OR g.payload->>'email' ILIKE $${i}
      OR p.payload->>'name' ILIKE $${i}
      OR rm.payload->>'name' ILIKE $${i}
    )`);
  }

  if (input.propertyId !== "all") {
    params.push(input.propertyId);
    clauses.push(`r.property_id = $${params.length}`);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const order =
    input.status === "completed"
      ? "ORDER BY r.check_in DESC, r.id DESC"
      : "ORDER BY r.check_in ASC, r.id ASC";

  const countResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM reservations r
     JOIN guests g ON g.id = r.guest_id
     JOIN properties p ON p.id = r.property_id
       AND g.organization_id = p.organization_id
     JOIN rooms rm ON rm.id = r.room_id
     ${whereSql}`,
    params,
  );
  const total = Number(countResult.rows[0]?.count ?? 0);
  const safeOffset = clampOffset(input.offset, total, input.pageSize);

  const listParams = [...params, input.pageSize, safeOffset];
  const limitIndex = listParams.length - 1;
  const offsetIndex = listParams.length;

  const rows = await pool.query<{
    reservation_payload: Record<string, unknown>;
    guest_payload: Record<string, unknown>;
    property_payload: Record<string, unknown>;
    room_payload: Record<string, unknown>;
    registration_payload: Record<string, unknown> | null;
  }>(
    `SELECT
       r.payload AS reservation_payload,
       g.payload AS guest_payload,
       p.payload AS property_payload,
       rm.payload AS room_payload,
       reg.payload AS registration_payload
     FROM reservations r
     JOIN guests g ON g.id = r.guest_id
     JOIN properties p ON p.id = r.property_id
       AND g.organization_id = p.organization_id
     JOIN rooms rm ON rm.id = r.room_id
     LEFT JOIN registrations reg ON reg.reservation_id = r.id
     ${whereSql}
     ${order}
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    listParams,
  );

  return { rows: rows.rows, total };
}
