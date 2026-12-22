import { pool } from "../db.js";

type PaymentListInput = {
  offset: number;
  pageSize: number;
  query: string;
  propertyId: string;
  status: string;
  method: string;
  organizationId: string;
};

export async function listPayments(input: PaymentListInput) {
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

  const items = rows.rows.map((row) => {
    const reservation = row.reservation_payload ?? undefined;
    return {
      payment: row.payment_payload,
      reservation,
      guest: row.guest_payload ?? undefined,
      property: row.property_payload ?? undefined,
      code:
        (reservation?.code as string | undefined) ??
        (row.reservation_payload?.code as string | undefined) ??
        "—",
    };
  });

  return { items, total };
}
