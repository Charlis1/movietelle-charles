import { pool } from "../db.js";

export async function guestIsWritableInOrganization(
  guestId: string,
  organizationId: string,
): Promise<boolean> {
  const existing = await pool.query("SELECT 1 FROM guests WHERE id = $1", [
    guestId,
  ]);
  if (!existing.rowCount) {
    return true;
  }

  const linked = await pool.query(
    `SELECT 1
     FROM reservations r
     JOIN properties p ON p.id = r.property_id
     WHERE r.guest_id = $1 AND p.organization_id = $2
     LIMIT 1`,
    [guestId, organizationId],
  );
  return (linked.rowCount ?? 0) > 0;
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
