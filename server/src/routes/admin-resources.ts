import { Router } from "express";
import { isCalendarDate } from "../booking/availability.js";
import { syncReservationStayLock } from "../booking/room-stay-locks.js";
import { asyncRoute } from "../async-route.js";
import {
  persistPaymentUpdate,
  selectPropertyPayload,
  upsertGuestRow,
  upsertPropertyRow,
  upsertRoomRow,
  upsertRoomTypeRow,
  upsertSettingsRow,
  upsertTaskRow,
} from "../admin/resource-store.js";
import { todayISO } from "../lib/dates.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { paymentSummary } from "../admin/payment-summary.js";
import { asRecord } from "../lib/unknown.js";
import { errorMessage } from "../http-error.js";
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
  createRoomBlockInOrganization,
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

adminResourcesRouter.post(
  "/rooms/:id/blocks",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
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
    const result = await createRoomBlockInOrganization({
      roomId,
      organizationId: req.organization!.id,
      from,
      to,
      reason: reason.trim(),
    });
    switch (result.kind) {
      case "created":
        return res
          .status(201)
          .json({ id: result.id, roomId, from, to, reason: reason.trim() });
      case "room_not_found":
        return res.status(404).json(errorMessage("Room not found."));
      case "overlap":
        return res
          .status(409)
          .json(
            errorMessage(
              "These dates overlap a reservation, active hold or another block.",
            ),
          );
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
      const saved = await upsertGuestRow({
        id,
        organizationId,
        payload,
      });
      if (!saved) {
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
      const existingPayload = await selectPropertyPayload({
        id,
        organizationId,
      });
      const payload = preservePropertyListingFields(
        { ...property, id },
        existingPayload,
      );
      const saved = await upsertPropertyRow({
        id,
        organizationId,
        payload,
      });
      if (!saved) {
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
    const saved = await upsertRoomTypeRow({
      id,
      propertyId,
      organizationId,
      payload,
    });
    if (!saved) {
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
      const saved = await upsertRoomRow({
        id,
        propertyId,
        roomTypeId: room.roomTypeId,
        organizationId,
        payload,
      });
      if (!saved) {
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

      await persistPaymentUpdate({
        paymentId: id,
        reservationId,
        payment,
        reservation,
        organizationId,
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
      await upsertTaskRow({ id, payload: task });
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
      await upsertSettingsRow({ organizationId, settings });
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
