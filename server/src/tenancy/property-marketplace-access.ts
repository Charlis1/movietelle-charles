import { pool } from "../db.js";
import {
  isPropertyVisibleOnMarketplace,
  isVisibleOnMarketplace,
} from "./listing-status.js";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function assertHostAndPropertyBookable(
  organizationId: string,
  propertyId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const row = await pool.query<{
    org_payload: Record<string, unknown>;
    property_payload: Record<string, unknown> | null;
  }>(
    `SELECT o.payload AS org_payload, p.payload AS property_payload
     FROM organizations o
     LEFT JOIN properties p ON p.id = $2 AND p.organization_id = o.id
     WHERE o.id = $1`,
    [organizationId, propertyId],
  );
  const entry = row.rows[0];
  if (!entry?.property_payload) {
    return {
      ok: false,
      message: "This property is not available for booking.",
    };
  }
  if (!isVisibleOnMarketplace(asRecord(entry.org_payload))) {
    return {
      ok: false,
      message: "This host is not published on the marketplace.",
    };
  }
  if (!isPropertyVisibleOnMarketplace(asRecord(entry.property_payload))) {
    return {
      ok: false,
      message: "This property is not published for public booking.",
    };
  }
  return { ok: true };
}
