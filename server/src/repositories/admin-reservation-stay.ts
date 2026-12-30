import type { PoolClient } from "pg";
import { pool } from "../db.js";
import { asDbTimestamp, localTimestampExpr } from "./stay-timestamps.js";

export type ReservationStayRow = {
  payload: Record<string, unknown>;
  booking_status: string;
  operational_status: string;
  property_id: string;
  room_id: string;
  check_in: string;
  check_out: string;
};

export async function findReservationStayForOrganization(
  reservationId: string,
  organizationId: string,
): Promise<ReservationStayRow | null> {
  const row = await pool.query<ReservationStayRow>(
    `SELECT r.payload, r.booking_status, r.operational_status,
            r.property_id, r.room_id,
            ${localTimestampExpr("r.check_in")} AS check_in,
            ${localTimestampExpr("r.check_out")} AS check_out
     FROM reservations r
     JOIN properties p ON p.id = r.property_id
     WHERE r.id = $1 AND p.organization_id = $2`,
    [reservationId, organizationId],
  );
  return row.rows[0] ?? null;
}

export async function findRoomForStay(
  roomId: string,
): Promise<{ property_id: string; payload: Record<string, unknown> } | null> {
  const roomRow = await pool.query<{
    property_id: string;
    payload: Record<string, unknown>;
  }>(`SELECT property_id, payload FROM rooms WHERE id = $1`, [roomId]);
  return roomRow.rows[0] ?? null;
}

export async function findRoomTypePayload(
  roomTypeId: string,
): Promise<Record<string, unknown> | null> {
  const roomTypeRow = await pool.query<{ payload: Record<string, unknown> }>(
    `SELECT payload FROM room_types WHERE id = $1`,
    [roomTypeId],
  );
  return roomTypeRow.rows[0]?.payload ?? null;
}

export async function updateReservationRow(
  client: PoolClient,
  reservation: Record<string, unknown>,
  bookingStatus: string,
  operationalStatus: string,
): Promise<void> {
  const id = String(reservation.id);
  await client.query(
    `UPDATE reservations
     SET booking_status = $1,
         operational_status = $2,
         check_in = $3::timestamptz,
         check_out = $4::timestamptz,
         room_id = $5,
         property_id = $6,
         payload = $7::jsonb
     WHERE id = $8`,
    [
      bookingStatus,
      operationalStatus,
      asDbTimestamp(String(reservation.checkIn)),
      asDbTimestamp(String(reservation.checkOut)),
      String(reservation.roomId),
      String(reservation.propertyId),
      JSON.stringify(reservation),
      id,
    ],
  );
}
