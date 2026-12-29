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

export async function fetchGuestList(
  input: GuestListInput,
): Promise<GuestListRows> {
  const params: unknown[] = [input.organizationId];
  const having: string[] = [];

  const propertyFilter =
    input.propertyId !== "all"
      ? `AND r.property_id = $${params.push(input.propertyId)}`
      : "";

  const base = `
    FROM guests g
    JOIN reservations r ON r.guest_id = g.id ${propertyFilter}
    JOIN properties p ON p.id = r.property_id AND p.organization_id = $1
    WHERE g.organization_id = $1
  `;

  if (input.idStatus === "verified") {
    having.push(
      `(g.payload->>'idType') IS NOT NULL AND (g.payload->>'idNumber') IS NOT NULL AND (g.payload->>'idSubmittedAt') IS NOT NULL`,
    );
  } else if (input.idStatus === "pending") {
    having.push(
      `NOT (
        (g.payload->>'idType') IS NOT NULL
        AND (g.payload->>'idNumber') IS NOT NULL
        AND (g.payload->>'idSubmittedAt') IS NOT NULL
      )`,
    );
  }

  if (input.query) {
    const pattern = `%${input.query}%`;
    params.push(pattern);
    const i = params.length;
    having.push(`(
      g.payload->>'fullName' ILIKE $${i}
      OR g.payload->>'email' ILIKE $${i}
      OR g.payload->>'phone' ILIKE $${i}
      OR g.payload->>'city' ILIKE $${i}
      OR g.payload->>'country' ILIKE $${i}
    )`);
  }

  const havingSql = having.length ? `HAVING ${having.join(" AND ")}` : "";

  const countResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM (
       SELECT g.id
       ${base}
       GROUP BY g.id, g.payload
       ${havingSql}
     ) counted`,
    params,
  );
  const total = Number(countResult.rows[0]?.count ?? 0);

  const listParams = [...params, input.pageSize, input.offset];
  const limitIndex = listParams.length - 1;
  const offsetIndex = listParams.length;

  const rows = await pool.query<{
    guest_payload: Record<string, unknown>;
    reservation_count: string;
    active_count: string;
    completed_count: string;
    last_stay: string | null;
  }>(
    `SELECT
       g.payload AS guest_payload,
       COUNT(r.id)::text AS reservation_count,
       COUNT(r.id) FILTER (
         WHERE r.operational_status NOT IN ('checked_out', 'cancelled', 'expired')
       )::text AS active_count,
       COUNT(r.id) FILTER (
         WHERE r.operational_status = 'checked_out'
       )::text AS completed_count,
       MAX(r.check_in)::text AS last_stay
     ${base}
     GROUP BY g.id, g.payload
     ${havingSql}
     ORDER BY g.payload->>'fullName' ASC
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

  const listParams = [...params, input.pageSize, input.offset];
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
     ORDER BY pay.payload->>'paidAt' DESC NULLS LAST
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
      `r.operational_status IN ('not_started', 'in_progress', 'submitted', 'under_review', 'ready_for_arrival') AND r.check_out >= $${params.length}::date`,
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
      ? "ORDER BY r.check_in DESC"
      : "ORDER BY r.check_in ASC";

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

  const listParams = [...params, input.pageSize, input.offset];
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
