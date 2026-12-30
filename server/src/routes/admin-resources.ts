import { Router } from "express";
import { isCalendarDate } from "../booking/availability.js";
import { asyncRoute } from "../async-route.js";
import {
  deletePropertyInOrganization,
  deleteRoomInOrganization,
  deleteRoomTypeInOrganization,
  persistPaymentUpdate,
  selectPropertyPayload,
  upsertGuestRow,
  upsertPropertyRow,
  upsertRoomRow,
  upsertRoomTypeRow,
  upsertSettingsRow,
  upsertTaskRow,
} from "../repositories/admin-resources.js";
import {
  createManualReservationInOrganization,
  parseManualReservationInput,
} from "../admin/create-manual-reservation.js";
import { todayISO } from "../lib/dates.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { bookingId } from "../booking/records.js";
import { paymentSummary } from "../admin/payment-summary.js";
import {
  validateGuestUpsert,
  validatePaymentCreate,
  validatePropertyUpsert,
  validateRoomUpsert,
  validateTaskCreate,
  validateTaskPatch,
} from "../admin/resource-validation.js";
import { asRecord } from "../lib/unknown.js";
import { errorMessage } from "../http-error.js";
import { persistReservationStayUpdate } from "../admin/reservation-stay-patch.js";
import {
  mergeWorkspaceSettings,
  validateWorkspaceSettingsPatch,
} from "../settings/workspace-defaults.js";
import { buildAppSnapshot } from "../snapshot/build-app-snapshot.js";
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
    const invalidGuest = validateGuestUpsert(guest);
    if (invalidGuest) {
      return res.status(400).json(errorMessage(invalidGuest));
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
    const invalidProperty = validatePropertyUpsert(property);
    if (invalidProperty) {
      return res.status(400).json(errorMessage(invalidProperty));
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

adminResourcesRouter.delete(
  "/properties/:id",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const propertyId = String(req.params.id ?? "");
    const result = await deletePropertyInOrganization({
      propertyId,
      organizationId: req.organization!.id,
    });
    switch (result.kind) {
      case "deleted":
        return res.status(204).end();
      case "not_found":
        return res.status(404).json(errorMessage("Property not found."));
      case "conflict":
        return res.status(409).json(errorMessage(result.message));
    }
  }),
);

adminResourcesRouter.put(
  "/room-types/:id",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const id = String(req.params.id);
    const body = asRecord(req.body);
    const { propertyId, name, capacity, baseRate } = body;
    const rawSizeSqm =
      body.sizeSqm === undefined || body.sizeSqm === null ? 0 : body.sizeSqm;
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
      typeof rawSizeSqm !== "number" ||
      !Number.isFinite(rawSizeSqm) ||
      rawSizeSqm < 0 ||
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
      sizeSqm: rawSizeSqm,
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

adminResourcesRouter.delete(
  "/room-types/:id",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const roomTypeId = String(req.params.id ?? "");
    const result = await deleteRoomTypeInOrganization({
      roomTypeId,
      organizationId: req.organization!.id,
    });
    switch (result.kind) {
      case "deleted":
        return res.status(204).end();
      case "not_found":
        return res.status(404).json(errorMessage("Room category not found."));
      case "conflict":
        return res.status(409).json(errorMessage(result.message));
    }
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
    const invalidRoom = validateRoomUpsert(room);
    if (invalidRoom) {
      return res.status(400).json(errorMessage(invalidRoom));
    }
    const propertyId = String(room.propertyId);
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

adminResourcesRouter.delete(
  "/rooms/:id",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const roomId = String(req.params.id ?? "");
    const result = await deleteRoomInOrganization({
      roomId,
      organizationId: req.organization!.id,
    });
    switch (result.kind) {
      case "deleted":
        return res.status(204).end();
      case "not_found":
        return res.status(404).json(errorMessage("Room not found."));
      case "conflict":
        return res.status(409).json(errorMessage(result.message));
    }
  }),
);

adminResourcesRouter.post(
  "/payments",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const validated = validatePaymentCreate(asRecord(req.body));
    if (!validated.ok) {
      return res.status(400).json(errorMessage(validated.message));
    }
    const { reservationId, amount, method, status, paidAt } = validated.value;
    const organizationId = req.organization!.id;
    try {
      const inOrg = await reservationBelongsToOrganization(
        reservationId,
        organizationId,
      );
      if (!inOrg) {
        return res
          .status(404)
          .json(errorMessage("Reservation not found in this host workspace."));
      }
      const data = await buildAppSnapshot(organizationId);
      const found = data.reservations.find(
        (item) => asRecord(item).id === reservationId,
      );
      if (!found) {
        return res
          .status(404)
          .json(errorMessage("Reservation not found in this host workspace."));
      }
      const paymentId = bookingId("pay");
      const reference =
        validated.value.reference ||
        `DESK-${paymentId.slice(-6).toUpperCase()}`;
      const payment = {
        id: paymentId,
        reservationId,
        amount,
        method,
        status,
        paidAt,
        reference,
        refundedAmount: 0,
      };
      const total = Number(asRecord(found).totalAmount ?? 0);
      const reservationPayments = [
        ...data.payments
          .map((item) => asRecord(item))
          .filter((item) => item.reservationId === reservationId),
        payment,
      ];
      const summary = paymentSummary(total, reservationPayments, status);
      const reservation = {
        ...asRecord(found),
        paymentStatus: summary.paymentStatus,
        balance: summary.balance,
      };
      const transaction =
        status === "paid" || status === "partial"
          ? {
              id: bookingId("txn"),
              attemptId: null,
              reservationId,
              kind: "charge",
              state: "SUCCEEDED",
              amount,
              method,
              reference,
              createdAt: paidAt,
              note: "Payment recorded from the admin desk.",
            }
          : null;

      await persistPaymentUpdate({
        paymentId,
        reservationId,
        payment,
        reservation,
        transaction,
        organizationId,
      });

      return res.status(201).json({ payment, reservation, transaction });
    } catch (err) {
      console.error("payment create failed", err);
      return res.status(500).json(errorMessage("Unable to record payment."));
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

      const previousRefund = Number(current.refundedAmount ?? 0);
      const nextRefund = Number(payment.refundedAmount ?? 0);
      const refundDelta = Math.max(0, nextRefund - previousRefund);
      const transaction =
        refundDelta > 0
          ? {
              id: bookingId("txn"),
              attemptId: null,
              reservationId:
                typeof reservationId === "string" ? reservationId : null,
              kind: "refund",
              state: "SUCCEEDED",
              amount: refundDelta,
              method: String(payment.method ?? "Cash"),
              reference: `RF-${String(payment.reference ?? id.slice(-6))}`,
              createdAt: new Date().toISOString(),
              note: "Refund recorded from the payments ledger.",
            }
          : null;

      await persistPaymentUpdate({
        paymentId: id,
        reservationId,
        payment,
        reservation,
        transaction,
        organizationId,
      });

      return res.json({ payment, reservation, transaction });
    } catch (err) {
      console.error("payment update failed", err);
      return res.status(500).json(errorMessage("Unable to update payment."));
    }
  }),
);

adminResourcesRouter.post(
  "/tasks",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const validated = validateTaskCreate(asRecord(req.body));
    if (!validated.ok) {
      return res.status(400).json(errorMessage(validated.message));
    }
    const organizationId = req.organization!.id;
    try {
      const inOrg = await roomBelongsToOrganization(
        validated.value.roomId,
        organizationId,
      );
      if (!inOrg) {
        return res
          .status(404)
          .json(errorMessage("Room not found in this host workspace."));
      }
      const task = {
        id: bookingId("tsk"),
        title: validated.value.title,
        type: validated.value.type,
        status: "pending",
        assignee: validated.value.assignee,
        roomId: validated.value.roomId,
        dueAt: validated.value.dueAt,
      };
      await upsertTaskRow({ id: task.id, payload: task });
      return res.status(201).json({ task });
    } catch (err) {
      console.error("task create failed", err);
      return res.status(500).json(errorMessage("Unable to create task."));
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
      const validatedTask = validateTaskPatch(patch);
      if (!validatedTask.ok) {
        return res.status(400).json(errorMessage(validatedTask.message));
      }
      const task = {
        ...asRecord(current),
        ...(validatedTask.status ? { status: validatedTask.status } : {}),
        id,
      };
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
      const mergedSettings = mergeWorkspaceSettings({
        ...asRecord(data.settings),
        ...patch,
      });
      if (
        mergedSettings.depositPolicy === "percentage" &&
        mergedSettings.depositValue > 100
      ) {
        return res
          .status(400)
          .json(errorMessage("Percentage deposit cannot exceed 100%."));
      }
      await upsertSettingsRow({ organizationId, settings: mergedSettings });
      return res.json({ settings: mergedSettings });
    } catch (err) {
      console.error("settings update failed", err);
      return res.status(500).json(errorMessage("Unable to save settings."));
    }
  }),
);

adminResourcesRouter.post(
  "/reservations",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const parsed = parseManualReservationInput(req.body);
    if (!parsed.ok) {
      return res.status(400).json(errorMessage(parsed.message));
    }
    try {
      const result = await createManualReservationInOrganization({
        organizationId: req.organization!.id,
        booking: parsed.value,
      });
      if (!result.ok) {
        return res.status(result.status).json(errorMessage(result.message));
      }
      return res.status(201).json(result.records);
    } catch (err) {
      console.error("manual reservation creation failed", err);
      return res
        .status(500)
        .json(errorMessage("Unable to create reservation."));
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
      const result = await persistReservationStayUpdate({
        reservationId: id,
        patch,
        organizationId: req.organization!.id,
      });
      if (!result.ok) {
        return res.status(result.status).json(errorMessage(result.message));
      }
      return res.json({ reservation: result.reservation });
    } catch (err) {
      console.error("reservation update failed", err);
      return res
        .status(500)
        .json(errorMessage("Unable to update reservation."));
    }
  }),
);
