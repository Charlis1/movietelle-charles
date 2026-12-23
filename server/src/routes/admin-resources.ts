import { randomUUID } from "node:crypto";
import { Router } from "express";
import { isCalendarDate } from "../booking/availability.js";
import { syncReservationStayLock } from "../booking/room-stay-locks.js";
import { asyncRoute } from "../async-route.js";
import { pool } from "../db.js";
import { todayISO } from "../lib/dates.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import {
  mergeReservationStayPatch,
  persistReservationRow,
} from "../admin/reservation-stay-patch.js";
import {
  mergeWorkspaceSettings,
  validateWorkspaceSettingsPatch,
} from "../settings/workspace-defaults.js";
import { buildAppSnapshot } from "../snapshot/build-app-snapshot.js";
import { withTransaction } from "../db/with-transaction.js";
import { requireOrganizationMembership } from "../tenancy/membership.js";
import { requireOrganization } from "../tenancy/organization.js";
import {
  deleteRoomBlockInOrganization,
  guestIsWritableInOrganization,
  paymentBelongsToOrganization,
  reservationBelongsToOrganization,
  roomBelongsToOrganization,
} from "../tenancy/resource-ownership.js";
import { mergePaymentPatch } from "../tenancy/payment-patch.js";
import { preservePropertyListingFields } from "../tenancy/listing-status.js";
import { requireOrganizationRole } from "../tenancy/roles.js";

export const adminResourcesRouter = Router();
adminResourcesRouter.use(requireAdminAuth);
adminResourcesRouter.use(requireOrganization());
adminResourcesRouter.use(requireOrganizationMembership());

function errorMessage(message: string) {
  return { error: { message } };
}

adminResourcesRouter.post(
  "/rooms/:id/blocks",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const organizationId = req.organization!.id;
    const roomId = String(req.params.id);
    const { from, to, reason = "" } = asRecord(req.body);
    if (
      !isCalendarDate(from) ||
      !isCalendarDate(to) ||
      from >= to ||
      from < todayISO()
    ) {
      return res
        .status(400)
        .json(
          errorMessage(
            "Choose a start date today or later and a later end date.",
          ),
        );
    }
    if (typeof reason !== "string" || reason.length > 200) {
      return res
        .status(400)
        .json(errorMessage("Use up to 200 characters for the reason."));
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const room = await client.query(
        `SELECT r.id
         FROM rooms r
         JOIN properties p ON p.id = r.property_id
         WHERE r.id = $1 AND p.organization_id = $2
         FOR UPDATE OF r`,
        [roomId, organizationId],
      );
      if (!room.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json(errorMessage("Room not found."));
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
             AND check_in < $4 AND check_out > $3
           UNION ALL
           SELECT 1 FROM booking_holds WHERE payload->>'roomId' = $2
             AND payload->>'status' = 'active'
             AND (payload->>'expiresAt')::timestamptz > now()
             AND (payload->>'checkIn')::date < $4 AND (payload->>'checkOut')::date > $3
         )`,
        [id, roomId, from, to, reason.trim()],
      );
      await client.query("COMMIT");
      if (!result.rowCount) {
        return res
          .status(409)
          .json(
            errorMessage(
              "These dates overlap a reservation, active hold or another block.",
            ),
          );
      }
      return res
        .status(201)
        .json({ id, roomId, from, to, reason: reason.trim() });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }),
);

adminResourcesRouter.delete(
  "/rooms/:id/blocks/:blockId",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const deleted = await deleteRoomBlockInOrganization({
      blockId: String(req.params.blockId),
      roomId: String(req.params.id),
      organizationId: req.organization!.id,
    });
    if (!deleted) {
      return res.status(404).json(errorMessage("Room block not found."));
    }
    return res.status(204).end();
  }),
);

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function netPaid(payments: Array<Record<string, unknown>>): number {
  return payments.reduce((sum, payment) => {
    const status = String(payment.status ?? "");
    if (status !== "paid" && status !== "partial") {
      return sum;
    }
    const amount = Number(payment.amount ?? 0);
    const refunded = Number(payment.refundedAmount ?? 0);
    return sum + Math.max(0, amount - refunded);
  }, 0);
}

function paymentSummary(
  total: number,
  payments: Array<Record<string, unknown>>,
  fallbackStatus: string,
): { balance: number; paymentStatus: string } {
  const paid = netPaid(payments);
  const balance = Math.max(0, total - paid);
  const paymentStatus =
    balance <= 0 && total > 0
      ? "paid"
      : paid > 0
        ? "partial"
        : fallbackStatus === "refunded"
          ? "refunded"
          : "pending";
  return { balance, paymentStatus };
}

adminResourcesRouter.put(
  "/guests/:id",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const guest = asRecord(req.body);
    if (guest.id && guest.id !== id) {
      return res.status(400).json(errorMessage("Guest id mismatch."));
    }
    const organizationId = req.organization!.id;
    const writable = await guestIsWritableInOrganization(id, organizationId);
    if (!writable) {
      return res
        .status(404)
        .json(errorMessage("Guest not found in this host workspace."));
    }
    const payload = { ...guest, id };
    try {
      const result = await pool.query(
        `INSERT INTO guests (id, organization_id, payload)
         VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
         WHERE guests.organization_id = EXCLUDED.organization_id`,
        [id, organizationId, JSON.stringify(payload)],
      );
      if (!result.rowCount) {
        return res
          .status(404)
          .json(errorMessage("Guest not found in this host workspace."));
      }
      return res.json({ guest: payload });
    } catch (err) {
      console.error("guest upsert failed", err);
      return res.status(500).json(errorMessage("Unable to save guest."));
    }
  }),
);

adminResourcesRouter.put(
  "/properties/:id",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const property = asRecord(req.body);
    if (property.id && property.id !== id) {
      return res.status(400).json(errorMessage("Property id mismatch."));
    }
    try {
      const organizationId = req.organization!.id;
      const existing = await pool.query<{ payload: Record<string, unknown> }>(
        `SELECT payload FROM properties WHERE id = $1 AND organization_id = $2`,
        [id, organizationId],
      );
      const existingPayload = asRecord(existing.rows[0]?.payload);
      const payload = preservePropertyListingFields(
        { ...property, id },
        existingPayload,
      );
      const result = await pool.query(
        `INSERT INTO properties (id, organization_id, payload) VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
       WHERE properties.organization_id = EXCLUDED.organization_id`,
        [id, organizationId, JSON.stringify(payload)],
      );
      if (!result.rowCount) {
        return res.status(404).json(errorMessage("Property not found."));
      }
      return res.json({ property: payload });
    } catch (err) {
      console.error("property upsert failed", err);
      return res.status(500).json(errorMessage("Unable to save property."));
    }
  }),
);

adminResourcesRouter.put(
  "/room-types/:id",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const id = String(req.params.id);
    const body = asRecord(req.body);
    const { propertyId, name, capacity, baseRate, sizeSqm } = body;
    const amenities = body.amenities ?? [];
    const photos = body.photos ?? [];
    if (
      (body.id !== undefined && body.id !== id) ||
      !id.trim() ||
      typeof propertyId !== "string" ||
      !propertyId.trim() ||
      typeof name !== "string" ||
      !name.trim() ||
      typeof capacity !== "number" ||
      !Number.isSafeInteger(capacity) ||
      capacity < 1 ||
      typeof baseRate !== "number" ||
      !Number.isFinite(baseRate) ||
      baseRate <= 0 ||
      typeof sizeSqm !== "number" ||
      !Number.isFinite(sizeSqm) ||
      sizeSqm <= 0 ||
      !Array.isArray(amenities) ||
      !Array.isArray(photos) ||
      ![...amenities, ...photos].every((value) => typeof value === "string")
    ) {
      return res.status(400).json(errorMessage("Invalid room type details."));
    }
    const payload = {
      name: name.trim(),
      capacity,
      baseRate,
      sizeSqm,
      amenities,
      photos,
      description: String(body.description ?? ""),
      bedConfiguration: String(
        body.bedConfiguration ?? "Bed details on request",
      ),
    };
    const organizationId = req.organization!.id;
    const result = await pool.query(
      `INSERT INTO room_types (id, property_id, payload)
       SELECT $1, p.id, $3::jsonb FROM properties p
       WHERE p.id = $2 AND p.organization_id = $4
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload
       WHERE room_types.property_id = EXCLUDED.property_id`,
      [id, propertyId, JSON.stringify(payload), organizationId],
    );
    if (!result.rowCount) {
      return res.status(409).json(errorMessage("Invalid room type property."));
    }
    return res.json({ roomType: { ...payload, id, propertyId } });
  }),
);

adminResourcesRouter.put(
  "/rooms/:id",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const room = asRecord(req.body);
    if (room.id && room.id !== id) {
      return res.status(400).json(errorMessage("Room id mismatch."));
    }
    const propertyId = room.propertyId;
    if (typeof propertyId !== "string" || !propertyId) {
      return res.status(400).json(errorMessage("Room requires propertyId."));
    }
    const payload = { ...room, id };
    try {
      const organizationId = req.organization!.id;
      const result = await pool.query(
        `INSERT INTO rooms (id, property_id, payload)
         SELECT $1, rt.property_id, $3::jsonb FROM room_types rt
         JOIN properties p ON p.id = rt.property_id
         WHERE rt.id = $4 AND rt.property_id = $2 AND p.organization_id = $5
       ON CONFLICT (id) DO UPDATE SET
         property_id = EXCLUDED.property_id,
         payload = EXCLUDED.payload
       WHERE rooms.property_id = EXCLUDED.property_id`,
        [
          id,
          propertyId,
          JSON.stringify(payload),
          room.roomTypeId,
          organizationId,
        ],
      );
      if (!result.rowCount) {
        return res
          .status(400)
          .json(errorMessage("Choose a valid room type for this property."));
      }
      return res.json({ room: payload });
    } catch (err) {
      console.error("room upsert failed", err);
      return res.status(500).json(errorMessage("Unable to save room."));
    }
  }),
);

adminResourcesRouter.patch(
  "/payments/:id",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const patch = asRecord(req.body);
    const organizationId = req.organization!.id;
    try {
      const owned = await paymentBelongsToOrganization(id, organizationId);
      if (!owned) {
        return res.status(404).json(errorMessage("Payment not found."));
      }

      const data = await buildAppSnapshot(organizationId);
      const current = data.payments.find((item) => asRecord(item).id === id) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        return res.status(404).json(errorMessage("Payment not found."));
      }

      const merged = mergePaymentPatch(asRecord(current), patch);
      if (!merged.ok) {
        return res.status(400).json(errorMessage(merged.message));
      }
      const payment = merged.payment;
      const reservationId = payment.reservationId;
      let reservation: Record<string, unknown> | null = null;
      if (typeof reservationId === "string") {
        const inOrg = await reservationBelongsToOrganization(
          reservationId,
          organizationId,
        );
        if (!inOrg) {
          return res
            .status(404)
            .json(errorMessage("Payment reservation not found."));
        }
        const found = data.reservations.find(
          (item) => asRecord(item).id === reservationId,
        );
        if (found) {
          const total = Number(asRecord(found).totalAmount ?? 0);
          const reservationPayments = data.payments
            .map((item) => asRecord(item))
            .filter((item) => item.reservationId === reservationId)
            .map((item) => (item.id === id ? payment : item));
          const summary = paymentSummary(
            total,
            reservationPayments,
            String(payment.status ?? "pending"),
          );
          reservation = {
            ...asRecord(found),
            paymentStatus: summary.paymentStatus,
            balance: summary.balance,
          };
        }
      }

      await withTransaction(async (client) => {
        await client.query(
          `INSERT INTO payments (id, reservation_id, payload) VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           reservation_id = EXCLUDED.reservation_id,
           payload = EXCLUDED.payload`,
          [
            id,
            typeof reservationId === "string" ? reservationId : null,
            JSON.stringify(payment),
          ],
        );
        if (reservation && typeof reservation.id === "string") {
          await client.query(
            `UPDATE reservations r
             SET payload = $1::jsonb
             FROM properties p
             WHERE r.id = $2
               AND p.id = r.property_id
               AND p.organization_id = $3`,
            [JSON.stringify(reservation), reservation.id, organizationId],
          );
        }
      });

      return res.json({ payment, reservation });
    } catch (err) {
      console.error("payment update failed", err);
      return res.status(500).json(errorMessage("Unable to update payment."));
    }
  }),
);

adminResourcesRouter.patch(
  "/tasks/:id",
  requireOrganizationRole("staff"),
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const patch = asRecord(req.body);
    const organizationId = req.organization!.id;
    try {
      const data = await buildAppSnapshot(organizationId);
      const current = data.tasks.find((item) => asRecord(item).id === id);
      if (!current) {
        return res.status(404).json(errorMessage("Task not found."));
      }
      const task = { ...asRecord(current), ...patch, id };
      const roomId = asRecord(task).roomId;
      if (typeof roomId === "string" && roomId) {
        const inOrg = await roomBelongsToOrganization(roomId, organizationId);
        if (!inOrg) {
          return res
            .status(400)
            .json(errorMessage("Task room is not in this host workspace."));
        }
      }
      await pool.query(
        `INSERT INTO staff_tasks (id, payload) VALUES ($1, $2::jsonb)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [id, JSON.stringify(task)],
      );
      return res.json({ task });
    } catch (err) {
      console.error("task update failed", err);
      return res.status(500).json(errorMessage("Unable to update task."));
    }
  }),
);

adminResourcesRouter.patch(
  "/settings",
  requireOrganizationRole("owner"),
  asyncRoute(async (req, res) => {
    const patch = asRecord(req.body);
    const invalid = validateWorkspaceSettingsPatch(patch);
    if (invalid) {
      return res.status(400).json(errorMessage(invalid));
    }
    try {
      const organizationId = req.organization!.id;
      const data = await buildAppSnapshot(organizationId);
      const settings = mergeWorkspaceSettings({
        ...asRecord(data.settings),
        ...patch,
      });
      await pool.query(
        `INSERT INTO app_settings (id, payload) VALUES ($1, $2::jsonb)
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
        [organizationId, JSON.stringify(settings)],
      );
      return res.json({ settings });
    } catch (err) {
      console.error("settings update failed", err);
      return res.status(500).json(errorMessage("Unable to save settings."));
    }
  }),
);

adminResourcesRouter.patch(
  "/reservations/:id",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const id = String(req.params.id ?? "");
    const patch = asRecord(req.body);
    try {
      const merged = await mergeReservationStayPatch(
        id,
        patch,
        req.organization!.id,
      );
      if (!merged.ok) {
        return res.status(merged.status).json(errorMessage(merged.message));
      }
      const reservation = merged.reservation;
      const bookingStatus = String(reservation.bookingStatus ?? "confirmed");
      const operationalStatus = String(
        reservation.operationalStatus ?? "not_started",
      );
      const affectsInventory =
        patch.checkIn !== undefined ||
        patch.checkOut !== undefined ||
        patch.roomId !== undefined ||
        operationalStatus === "cancelled" ||
        operationalStatus === "expired";
      try {
        await withTransaction(async (client) => {
          if (affectsInventory) {
            const lockOk = await syncReservationStayLock(client, {
              reservationId: id,
              roomId: String(reservation.roomId),
              checkIn: String(reservation.checkIn),
              checkOut: String(reservation.checkOut),
              active: !["cancelled", "expired"].includes(operationalStatus),
            });
            if (!lockOk) {
              throw new Error("ROOM_INVENTORY_CONFLICT");
            }
          }
          await persistReservationRow(
            client,
            reservation,
            bookingStatus,
            operationalStatus,
          );
        });
      } catch (error) {
        if (
          error instanceof Error &&
          error.message === "ROOM_INVENTORY_CONFLICT"
        ) {
          return res
            .status(409)
            .json(
              errorMessage(
                "That room is not available for the selected dates.",
              ),
            );
        }
        throw error;
      }
      return res.json({ reservation });
    } catch (err) {
      console.error("reservation update failed", err);
      return res
        .status(500)
        .json(errorMessage("Unable to update reservation."));
    }
  }),
);
