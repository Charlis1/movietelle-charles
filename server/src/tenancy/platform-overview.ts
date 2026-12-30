import { asRecord } from "../lib/unknown.js";
import { findPlatformHostDirectoryRows } from "../repositories/platform-overview.js";
import {
  listingStatusFromPayload,
  type ListingStatus,
} from "./listing-status.js";

export type PlatformHostDirectoryItem = {
  organizationId: string;
  slug: string;
  name: string;
  tagline: string;
  listingStatus: ListingStatus;
  propertyCount: number;
  livePropertyCount: number;
  pendingPropertyCount: number;
  roomCount: number;
  reservationCount: number;
  collectedRevenue: number;
  createdAt: string;
};

export type PlatformOverviewMetrics = {
  totalHosts: number;
  approvedHosts: number;
  pendingHosts: number;
  liveProperties: number;
  pendingProperties: number;
  totalRooms: number;
  totalReservations: number;
  totalRevenue: number;
};

export type PlatformOverview = {
  metrics: PlatformOverviewMetrics;
  hosts: PlatformHostDirectoryItem[];
};

export async function getPlatformOverview(): Promise<PlatformOverview> {
  const rows = await findPlatformHostDirectoryRows();
  const hosts: PlatformHostDirectoryItem[] = rows.map((row) => {
    const payload = asRecord(row.payload);
    const name =
      typeof payload.name === "string" && payload.name.trim()
        ? payload.name.trim()
        : row.slug;
    const tagline =
      typeof payload.tagline === "string" ? payload.tagline.trim() : "";

    return {
      organizationId: row.id,
      slug: row.slug,
      name,
      tagline,
      listingStatus: listingStatusFromPayload(payload),
      propertyCount: Number(row.property_count) || 0,
      livePropertyCount: Number(row.live_property_count) || 0,
      pendingPropertyCount: Number(row.pending_property_count) || 0,
      roomCount: Number(row.room_count) || 0,
      reservationCount: Number(row.reservation_count) || 0,
      collectedRevenue: Number(row.collected_revenue) || 0,
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at ?? ""),
    };
  });

  const metrics: PlatformOverviewMetrics = {
    totalHosts: hosts.length,
    approvedHosts: hosts.filter((h) => h.listingStatus === "approved").length,
    pendingHosts: hosts.filter((h) => h.listingStatus === "pending").length,
    liveProperties: hosts.reduce((sum, h) => sum + h.livePropertyCount, 0),
    pendingProperties: hosts.reduce(
      (sum, h) => sum + h.pendingPropertyCount,
      0,
    ),
    totalRooms: hosts.reduce((sum, h) => sum + h.roomCount, 0),
    totalReservations: hosts.reduce((sum, h) => sum + h.reservationCount, 0),
    totalRevenue: hosts.reduce((sum, h) => sum + h.collectedRevenue, 0),
  };

  return { metrics, hosts };
}
