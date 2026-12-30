import { pool } from "../db.js";

export type PlatformOrgRow = {
  id: string;
  slug: string;
  payload: unknown;
  property_count: string;
  live_property_count: string;
  pending_property_count: string;
  room_count: string;
  reservation_count: string;
  collected_revenue: string;
};

export async function findPlatformHostDirectoryRows(): Promise<
  PlatformOrgRow[]
> {
  const result = await pool.query<PlatformOrgRow>(`
    SELECT
      o.id,
      o.slug,
      o.payload,
      COALESCE(p.property_count, 0)::text AS property_count,
      COALESCE(p.live_property_count, 0)::text AS live_property_count,
      COALESCE(p.pending_property_count, 0)::text AS pending_property_count,
      COALESCE(r.room_count, 0)::text AS room_count,
      COALESCE(res.reservation_count, 0)::text AS reservation_count,
      COALESCE(pay.collected_revenue, 0)::text AS collected_revenue
    FROM organizations o
    LEFT JOIN (
      SELECT
        organization_id,
        COUNT(*) FILTER (
          WHERE COALESCE((payload->>'archived')::boolean, false) = false
        ) AS property_count,
        COUNT(*) FILTER (
          WHERE payload->>'listingStatus' = 'approved'
            AND COALESCE((payload->>'archived')::boolean, false) = false
        ) AS live_property_count,
        COUNT(*) FILTER (
          WHERE payload->>'listingStatus' = 'pending'
            AND COALESCE((payload->>'archived')::boolean, false) = false
        ) AS pending_property_count
      FROM properties
      GROUP BY organization_id
    ) p ON p.organization_id = o.id
    LEFT JOIN (
      SELECT pr.organization_id, COUNT(*) AS room_count
      FROM rooms rm
      JOIN properties pr ON pr.id = rm.property_id
      GROUP BY pr.organization_id
    ) r ON r.organization_id = o.id
    LEFT JOIN (
      SELECT
        pr.organization_id,
        COUNT(*) FILTER (
          WHERE res.booking_status <> 'cancelled'
            AND res.operational_status <> 'cancelled'
        ) AS reservation_count
      FROM reservations res
      JOIN properties pr ON pr.id = res.property_id
      GROUP BY pr.organization_id
    ) res ON res.organization_id = o.id
    LEFT JOIN (
      SELECT
        pr.organization_id,
        SUM(
          CASE
            WHEN pay.payload->>'status' IN ('paid', 'settled', 'completed')
              AND (pay.payload->>'amount') ~ '^[0-9]+(\\.[0-9]+)?$'
            THEN (pay.payload->>'amount')::numeric
            ELSE 0
          END
        ) AS collected_revenue
      FROM payments pay
      JOIN reservations res ON res.id = pay.reservation_id
      JOIN properties pr ON pr.id = res.property_id
      GROUP BY pr.organization_id
    ) pay ON pay.organization_id = o.id
    ORDER BY o.slug ASC
  `);
  return result.rows;
}
