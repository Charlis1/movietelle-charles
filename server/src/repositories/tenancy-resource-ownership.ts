import { randomUUID } from "node:crypto";
import { pool } from "../db.js";
import { withTransaction } from "../db/with-transaction.js";

export async function findGuestOrganizationRow(
  guestId: string,
): Promise<{ organization_id: string | null } | null> {
  const existing = await pool.query<{ organization_id: string | null }>(
    "SELECT organization_id FROM guests WHERE id = $1",
    [guestId],
  );
  return existing.rows[0] ?? null;
}

export async function paymentBelongsToOrganization(
  paymentId: string,
  organizationId: string,
): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1
     FROM payments pay
     JOIN reservations r ON r.id = pay.reservation_id
     JOIN properties p ON p.id = r.property_id
     WHERE pay.id = $1 AND p.organization_id = $2`,
    [paymentId, organizationId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function reservationBelongsToOrganization(
  reservationId: string,
  organizationId: string,
): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1
     FROM reservations r
     JOIN properties p ON p.id = r.property_id
     WHERE r.id = $1 AND p.organization_id = $2`,
    [reservationId, organizationId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function roomBelongsToOrganization(
  roomId: string,
  organizationId: string,
): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1
     FROM rooms r
     JOIN properties p ON p.id = r.property_id
     WHERE r.id = $1 AND p.organization_id = $2`,
    [roomId, organizationId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function deleteRoomBlockInOrganization(input: {
  blockId: string;
  roomId: string;
  organizationId: string;
}): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM room_blocks rb
     USING rooms r
     JOIN properties p ON p.id = r.property_id
     WHERE rb.id = $1
       AND rb.room_id = r.id
       AND r.id = $2
       AND p.organization_id = $3`,
    [input.blockId, input.roomId, input.organizationId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function insertRoomBlockInOrganization(input: {
  roomId: string;
  organizationId: string;
  from: string;
  to: string;
  reason: string;
}): Promise<{ roomFound: boolean; inserted: boolean; id: string }> {
  return withTransaction(async (client) => {
    const room = await client.query(
      `SELECT r.id
       FROM rooms r
       JOIN properties p ON p.id = r.property_id
       WHERE r.id = $1 AND p.organization_id = $2
       FOR UPDATE OF r`,
      [input.roomId, input.organizationId],
    );
    if (!room.rowCount) {
      return { roomFound: false, inserted: false, id: "" };
    }
    const id = randomUUID();
    const result = await client.query(
      `INSERT INTO room_blocks (id, room_id, starts_on, ends_on, reason)
       SELECT $1, $2, $3::date, $4::date, $5
       WHERE NOT EXISTS (
         SELECT 1 FROM room_blocks WHERE room_id = $2
           AND starts_on < $4 AND ends_on > $3
         UNION ALL
         SELECT 1 FROM reservations WHERE room_id = $2
           AND operational_status NOT IN ('cancelled', 'expired')
           AND check_in < ($4::date::timestamp AT TIME ZONE 'Asia/Manila')
           AND check_out > ($3::date::timestamp AT TIME ZONE 'Asia/Manila')
         UNION ALL
         SELECT 1 FROM booking_holds WHERE payload->>'roomId' = $2
           AND payload->>'status' = 'active'
           AND (payload->>'expiresAt')::timestamptz > now()
           AND (
             (CASE
               WHEN position('T' in payload->>'checkIn') > 0 THEN payload->>'checkIn'
               ELSE (payload->>'checkIn') || 'T00:00'
             END)::timestamp AT TIME ZONE 'Asia/Manila'
           ) < ($4::date::timestamp AT TIME ZONE 'Asia/Manila')
           AND (
             (CASE
               WHEN position('T' in payload->>'checkOut') > 0 THEN payload->>'checkOut'
               ELSE (payload->>'checkOut') || 'T00:00'
             END)::timestamp AT TIME ZONE 'Asia/Manila'
           ) > ($3::date::timestamp AT TIME ZONE 'Asia/Manila')
       )`,
      [id, input.roomId, input.from, input.to, input.reason],
    );
    return { roomFound: true, inserted: Boolean(result.rowCount), id };
  });
}
