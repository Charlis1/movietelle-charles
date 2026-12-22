import { pool } from "../db.js";

type ReservationListInput = {
  offset: number;
  pageSize: number;
  query: string;
  propertyId: string;
  status: string;
  today: string;
  organizationId: string;
};

export async function listReservations(input: ReservationListInput) {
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

  const items = rows.rows.map((row) => ({
    reservation: row.reservation_payload,
    guest: row.guest_payload,
    property: row.property_payload,
    room: row.room_payload,
    registration: row.registration_payload ?? undefined,
  }));

  return { items, total };
}
