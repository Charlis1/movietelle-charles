import { pool } from "../db.js";

type GuestListInput = {
  offset: number;
  pageSize: number;
  query: string;
  propertyId: string;
  idStatus: string;
  organizationId: string;
};

export async function listGuests(input: GuestListInput) {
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

  const items = rows.rows.map((row) => {
    const guest = row.guest_payload;
    const idOnFile = Boolean(
      guest.idType && guest.idNumber && guest.idSubmittedAt,
    );
    const reservationCount = Number(row.reservation_count);
    return {
      guest,
      reservations: [] as unknown[],
      activeCount: Number(row.active_count),
      completedCount: Number(row.completed_count),
      totalSpend: 0,
      lastStay: row.last_stay,
      idOnFile,
      reservationCount,
    };
  });

  return { items, total };
}
