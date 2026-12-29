import { asRecord } from "../lib/unknown.js";
import { findHostAndPropertyPayload } from "../repositories/tenancy-properties.js";
import {
  isPropertyVisibleOnMarketplace,
  isVisibleOnMarketplace,
} from "./listing-status.js";

export async function assertHostAndPropertyBookable(
  organizationId: string,
  propertyId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const entry = await findHostAndPropertyPayload(organizationId, propertyId);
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
