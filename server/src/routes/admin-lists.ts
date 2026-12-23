import { Router } from "express";
import { listGuests } from "../admin/list-guests.js";
import { listMeta, parseListParams } from "../admin/list-params.js";
import { listPayments } from "../admin/list-payments.js";
import { listReservations } from "../admin/list-reservations.js";
import { asyncRoute } from "../async-route.js";
import { todayISO } from "../lib/dates.js";
import { requireAdminAuth } from "../middleware/admin-auth.js";
import { requireOrganizationMembership } from "../tenancy/membership.js";
import { requireOrganization } from "../tenancy/organization.js";
import { requireOrganizationRole } from "../tenancy/roles.js";

export const adminListsRouter = Router();
adminListsRouter.use(requireAdminAuth);
adminListsRouter.use(requireOrganization());
adminListsRouter.use(requireOrganizationMembership());

function dateParam(value: unknown): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(`${value}T00:00:00Z`);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    ) {
      return value;
    }
  }
  return todayISO();
}

adminListsRouter.get(
  "/reservations",
  asyncRoute(async (req, res) => {
    const { page, pageSize, offset, query, propertyId } = parseListParams(
      req.query as Record<string, unknown>,
    );
    const status =
      typeof req.query.status === "string" ? req.query.status : "all";
    const today = dateParam(req.query.today);
    const { items, total } = await listReservations({
      offset,
      pageSize,
      query,
      propertyId,
      status,
      today,
      organizationId: req.organization!.id,
    });
    return res.json({
      items,
      ...listMeta(total, page, pageSize),
    });
  }),
);

adminListsRouter.get(
  "/guests",
  asyncRoute(async (req, res) => {
    const { page, pageSize, offset, query, propertyId } = parseListParams(
      req.query as Record<string, unknown>,
    );
    const idStatus =
      typeof req.query.idStatus === "string" ? req.query.idStatus : "all";
    const { items, total } = await listGuests({
      offset,
      pageSize,
      query,
      propertyId,
      idStatus,
      organizationId: req.organization!.id,
    });
    return res.json({
      items,
      ...listMeta(total, page, pageSize),
    });
  }),
);

adminListsRouter.get(
  "/payments",
  requireOrganizationRole("admin"),
  asyncRoute(async (req, res) => {
    const { page, pageSize, offset, query, propertyId } = parseListParams(
      req.query as Record<string, unknown>,
    );
    const status =
      typeof req.query.status === "string" ? req.query.status : "all";
    const method =
      typeof req.query.method === "string" ? req.query.method : "all";
    const { items, total } = await listPayments({
      offset,
      pageSize,
      query,
      propertyId,
      status,
      method,
      organizationId: req.organization!.id,
    });
    return res.json({
      items,
      ...listMeta(total, page, pageSize),
    });
  }),
);
